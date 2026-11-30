import { Role } from '@wb-lending/core';
import { applicationBody, createTestApp, resetCases, SEED, TestCtx, tokenFor } from './helpers';

const DIANE = SEED.staff.diane;

describe('aml-escalation', () => {
  let ctx: TestCtx;
  let officer: string;
  let diane: string;
  const createdApplicants: string[] = [];
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const pesos = (n: number) => n * 100;
  const count = async (table: string) => (await ctx.ds.query(`SELECT count(*)::int AS n FROM ${table}`))[0].n as number;
  const codes = (d: { reasons: { code: string }[] }) => d.reasons.map((r) => r.code);

  /** A synthetic applicant; every flag is explicit so each decline reason is isolated. */
  async function applicant(over: Record<string, unknown> = {}): Promise<string> {
    const a = {
      full_name: 'Test Applicant', date_of_birth: '1990-01-01', declared: 8_000_000, verified: 8_000_000, obligations: 0,
      years: 5, sanctions: false, dflt: false, stable: true, missed: false, ...over,
    };
    const [{ id }] = await ctx.ds.query(
      `INSERT INTO applicant (id, full_name, date_of_birth, declared_monthly_income_centavos, verified_monthly_income_centavos,
         monthly_obligations_centavos, years_as_customer, sanctions_match, existing_default, bureau_file, stable_inflow, recent_missed_payment)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, 'FULL', $9, $10) RETURNING id`,
      [a.full_name, a.date_of_birth, a.declared, a.verified, a.obligations, a.years, a.sanctions, a.dflt, a.stable, a.missed],
    );
    createdApplicants.push(id);
    return id;
  }

  const submit = async (applicantId: string, amountPesos = 50_000, tenorMonths = 12) =>
    (await ctx.http().post('/applications').set(auth(officer)).send(
      await applicationBody(ctx, officer, { applicantId, amount: pesos(amountPesos), tenorMonths }),
    ).expect(201)).body;
  const view = async (id: string, token = officer) => (await ctx.http().get(`/applications/${id}`).set(auth(token)).expect(200)).body;

  beforeAll(async () => {
    ctx = await createTestApp();
    officer = await tokenFor(ctx, SEED.staff.paolo);
    diane = await tokenFor(ctx, DIANE);
  });
  beforeEach(() => resetCases(ctx.ds));
  afterAll(async () => {
    // Remove the applicants this suite registered so other suites still see only the catalog applicants.
    await resetCases(ctx.ds);
    if (createdApplicants.length) await ctx.ds.query('DELETE FROM applicant WHERE id = ANY($1)', [createdApplicants]);
    await ctx.app.close();
  });

  describe('Sanctions decline creates an AML escalation', () => {
    // The seeded F6 sanctions applicant is Carlos Mendoza (the PRD's "Ramon Cruz" case); Ramon Cruz is seeded as a grey-zone referral.
    it('F6 Ramon Cruz is escalated', async () => {
      const app = await submit(SEED.applicant.sanctions);
      expect(app.status).toBe('DECLINED');
      expect(codes(app.decision)).toEqual(['KO_SANCTIONS']);

      const rows = await ctx.ds.query('SELECT * FROM aml_escalation');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        application_id: app.id,
        decision_record_id: app.decision.id,
        screening: { status: 'OK', match: true },
        reason_codes: ['KO_SANCTIONS'],
      });

      const detail = await view(app.id);
      expect(detail.application.status).toBe('DECLINED');
      const hist = await ctx.ds.query(
        `SELECT actor_name, actor_role, from_status, to_status FROM activity_history WHERE application_id = $1 AND action = 'Escalated to Compliance (AML)'`,
        [app.id],
      );
      expect(hist).toEqual([{ actor_name: 'Decision engine', actor_role: 'SYSTEM', from_status: 'DECLINED', to_status: 'DECLINED' }]);
    });

    it('Several knockouts still escalate once', async () => {
      const id = await applicant({ date_of_birth: new Date(Date.now() - 20.5 * 365.25 * 86400_000).toISOString().slice(0, 10), sanctions: true });
      const app = await submit(id);
      expect(app.status).toBe('DECLINED');
      expect(codes(app.decision).sort()).toEqual(['KO_AGE', 'KO_SANCTIONS']);
      expect(await count('aml_escalation')).toBe(1);
      const [{ reason_codes }] = await ctx.ds.query('SELECT reason_codes FROM aml_escalation');
      expect([...reason_codes].sort()).toEqual(['KO_AGE', 'KO_SANCTIONS']);
    });

    it('Other declines are not escalated', async () => {
      const young = await applicant({ date_of_birth: new Date(Date.now() - 20.5 * 365.25 * 86400_000).toISOString().slice(0, 10) });
      const defaulter = await applicant({ dflt: true });
      const lowScore = await applicant({
        years: 0, stable: false, missed: true, declared: 3_000_000, verified: 3_000_000, obligations: 0,
      });
      const a = await submit(young);
      const b = await submit(defaulter);
      const c = await submit(lowScore, 100_000, 12);
      expect(codes(a.decision)).toEqual(['KO_AGE']);
      expect(codes(b.decision)).toEqual(['KO_DEFAULT']);
      expect(codes(c.decision)).toEqual(['SCORE_BELOW_CUTOFF']);
      expect([a.status, b.status, c.status]).toEqual(['DECLINED', 'DECLINED', 'DECLINED']);
      expect(await count('aml_escalation')).toBe(0);
    });

    it('Escalation and decline commit together', async () => {
      await ctx.ds.query(`
        CREATE FUNCTION test_fail_escalation() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'forced escalation failure'; END; $$ LANGUAGE plpgsql`);
      await ctx.ds.query('CREATE TRIGGER test_fail_escalation BEFORE INSERT ON aml_escalation FOR EACH ROW EXECUTE FUNCTION test_fail_escalation()');
      let saved: string | undefined;
      try {
        const res = await ctx.http().post('/applications').set(auth(officer)).send(
          await applicationBody(ctx, officer, { applicantId: SEED.applicant.sanctions, amount: pesos(50_000), tenorMonths: 12 }),
        );
        // Submission survives a failed decision: the case stays SUBMITTED and the decision is retried later.
        expect(res.status).toBe(201);
        expect(res.body.status).toBe('SUBMITTED');
        expect(await count('decision_record')).toBe(0);
        expect(await count('aml_escalation')).toBe(0);
        // The application was saved as SUBMITTED; the failed decision left no status change or decision history.
        const [row] = await ctx.ds.query('SELECT id, status FROM application');
        saved = row?.id;
        if (row) {
          expect(row.status).toBe('SUBMITTED');
          const hist = await ctx.ds.query(`SELECT action FROM activity_history WHERE application_id = $1`, [row.id]);
          expect(hist.map((h: { action: string }) => h.action)).not.toContain('Escalated to Compliance (AML)');
          expect(hist.map((h: { action: string }) => h.action).join('|')).not.toMatch(/Automated decision/);
        }
      } finally {
        await ctx.ds.query('DROP TRIGGER test_fail_escalation ON aml_escalation');
        await ctx.ds.query('DROP FUNCTION test_fail_escalation()');
      }
      // A retry decides afresh.
      if (saved) {
        const { DecisioningService } = await import('@wb-lending/base');
        const out = await ctx.app.get(DecisioningService).decide(saved);
        expect(out.created).toBe(true);
        expect(await count('aml_escalation')).toBe(1);
      }
    });

    it('Deciding twice does not duplicate', async () => {
      const app = await submit(SEED.applicant.sanctions);
      const { DecisioningService } = await import('@wb-lending/base');
      const again = await ctx.app.get(DecisioningService).decide(app.id);
      expect(again.created).toBe(false);
      expect(again.record.id).toBe(app.decision.id);
      expect(await count('aml_escalation')).toBe(1);
      expect(await count(`activity_history WHERE action = 'Escalated to Compliance (AML)'`)).toBe(1);
    });
  });

  describe('Escalations are append-only', () => {
    it('No mutating route', async () => {
      const app = await submit(SEED.applicant.sanctions);
      const [{ id }] = await ctx.ds.query('SELECT id FROM aml_escalation');
      for (const t of [diane, officer]) {
        for (const method of ['put', 'patch', 'delete'] as const) {
          for (const path of [`/compliance/aml-escalations/${id}`, '/compliance/aml-escalations']) {
            const res = await ctx.http()[method](path).set(auth(t));
            expect([404, 405, 403]).toContain(res.status);
          }
        }
      }
      expect(await count('aml_escalation')).toBe(1);
      // The database itself also rejects UPDATE and DELETE.
      await expect(ctx.ds.query(`UPDATE aml_escalation SET reason_codes = '{}'`)).rejects.toThrow();
      await expect(ctx.ds.query('DELETE FROM aml_escalation')).rejects.toThrow();
      expect(app.id).toBeTruthy();
    });
  });

  describe('Compliance lists AML escalations', () => {
    it('Diane lists escalations', async () => {
      const app = await submit(SEED.applicant.sanctions);
      const res = await ctx.http().get('/compliance/aml-escalations').set(auth(diane)).expect(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toMatchObject({
        applicationId: app.id,
        reference: app.reference,
        applicantName: 'Carlos Mendoza',
        amountCentavos: 5_000_000,
        screening: { status: 'OK', match: true },
        reasonCodes: ['KO_SANCTIONS'],
      });
      expect(typeof res.body[0].escalatedAt).toBe('string');
    });

    it('Lists newest first', async () => {
      const first = await submit(SEED.applicant.sanctions);
      const second = await submit(await applicant({ full_name: 'Second Hit', sanctions: true }));
      const res = await ctx.http().get('/compliance/aml-escalations').set(auth(diane)).expect(200);
      expect(res.body.map((r: { applicationId: string }) => r.applicationId)).toEqual([second.id, first.id]);
    });

    it('Other roles refused', async () => {
      for (const id of [SEED.staff.paolo, SEED.staff.rina, SEED.staff.marco, SEED.staff.ella, SEED.staff.jun, SEED.staff.leo]) {
        const res = await ctx.http().get('/compliance/aml-escalations').set(auth(await tokenFor(ctx, id))).expect(403);
        expect(res.body).toMatchObject({ status: 403 });
      }
    });
  });

  describe('Case view', () => {
    it('GET /applications/:id includes the escalation, or null', async () => {
      const hit = await submit(SEED.applicant.sanctions);
      const clean = await submit(SEED.applicant.maria, 150_000, 24);
      for (const token of [officer, diane]) {
        const escalated = await view(hit.id, token);
        expect(escalated.amlEscalation).toMatchObject({
          decisionRecordId: hit.decision.id,
          screening: { status: 'OK', match: true },
          reasonCodes: ['KO_SANCTIONS'],
        });
        expect((await view(clean.id, token)).amlEscalation).toBeNull();
      }
    });

    it('Borrower sees no internal detail', async () => {
      const app = await submit(SEED.applicant.sanctions);
      const reason = app.decision.reasons[0];
      expect(reason.code).toBe('KO_SANCTIONS');
      expect(reason.borrower).not.toMatch(/score|watchlist|sanction|compliance|escalat|aml/i);
    });
  });

  describe('Compliance is read-only', () => {
    it('Sign in as Diane', async () => {
      const res = await ctx.http().post('/auth/demo-login').send({ userId: DIANE }).expect(200);
      expect(res.body.user ?? res.body).toMatchObject({ name: 'Diane Yu', role: Role.COMPLIANCE });
      const me = await ctx.http().get('/auth/me').set(auth(diane)).expect(200);
      expect(me.body).toMatchObject({ id: DIANE, name: 'Diane Yu', role: 'COMPLIANCE' });
      const list = await ctx.http().get('/auth/users');
      if (list.status === 200) expect(JSON.stringify(list.body)).toContain('Diane Yu');
    });

    it('Compliance can read cases', async () => {
      const app = await submit(SEED.applicant.maria, 150_000, 24);
      const list = await ctx.http().get('/applications').set(auth(diane)).expect(200);
      expect(list.body.length).toBeGreaterThan(0);
      await ctx.http().get(`/applications/${app.id}`).set(auth(diane)).expect(200);
    });

    /** Every non-GET route registered in the Nest (express) router. */
    function nonGetRoutes(): { method: string; path: string }[] {
      const router = ctx.app.getHttpAdapter().getInstance().router ?? ctx.app.getHttpAdapter().getInstance()._router;
      const out: { method: string; path: string }[] = [];
      for (const layer of router.stack) {
        if (!layer.route) continue;
        for (const method of Object.keys(layer.route.methods)) {
          if (method !== 'get' && method !== 'head' && layer.route.methods[method]) out.push({ method: method.toUpperCase(), path: layer.route.path });
        }
      }
      return out;
    }

    it('Compliance cannot change anything', async () => {
      const routes = nonGetRoutes();
      expect(routes.length).toBeGreaterThan(20);
      expect(routes).toContainEqual({ method: 'POST', path: '/simulators/borrower/restructure-requests' });

      const allowed: string[] = [];
      for (const r of routes) {
        const path = r.path.replace(/:[A-Za-z]+/g, '00000000-0000-4000-8000-0000000000aa');
        const res = await ctx.http()[r.method.toLowerCase() as 'post'](path).set(auth(diane)).send({});
        if (res.status !== 403) allowed.push(`${r.method} ${r.path} -> ${res.status}`);
        else expect(res.body).toMatchObject({ status: 403 });
      }
      // Only routes that are public or @AnySignedIn may answer Diane; everything else is refused.
      expect(allowed.map((a) => a.split(' -> ')[0])).toEqual(allowedNonGet);
      expect(await count('application')).toBe(0);
    });
  });
});

/** Non-GET routes that deliberately answer any caller (public or @AnySignedIn). */
const allowedNonGet = ['POST /auth/demo-login', 'POST /portal/auth/demo-login'];

import { ApplicationService, CREDIT_BUREAU, DecisionRecord, decide, seedDemoCases } from '@wb-lending/base';
import { applicationBody, createTestApp, resetCases, SEED, TestCtx, tokenFor } from './helpers';

const TIMEOUT_MS = 300;

describe('automated-decisioning', () => {
  let ctx: TestCtx;
  let officer: string;
  let leo: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const pesos = (n: number) => n * 100;

  /** Uploads the required documents, then POSTs; keeps the `.expect(status)` chaining the call sites use. */
  const create = (applicantId: string, amountPesos: number, tenorMonths: number) => ({
    expect: async (status: number) => {
      const body = await applicationBody(ctx, officer, { applicantId, amount: pesos(amountPesos), tenorMonths });
      return ctx.http().post('/applications').set(auth(officer)).send(body).expect(status);
    },
  });
  const view = async (id: string, token = officer) =>
    (await ctx.http().get(`/applications/${id}`).set(auth(token)).expect(200)).body;
  const setMode = (mode: string) => ctx.http().put('/simulators/credit-bureau').set(auth(leo)).send({ mode });
  const records = async () => (await ctx.ds.query('SELECT count(*)::int AS n FROM decision_record'))[0].n as number;
  const codes = (d: { reasons: { code: string }[] }) => d.reasons.map((r) => r.code);

  /** A saved SUBMITTED case with no decision record, as if the first decision attempt crashed. */
  async function insertUndecided(): Promise<string> {
    const [{ id }] = await ctx.ds.query(
      `INSERT INTO application (applicant_id, product_id, product_version_id, amount_centavos, tenor_months, purpose, status, created_by_id)
       VALUES ($1, $2, $3, 15000000, 24, 'Home renovation', 'SUBMITTED', $4) RETURNING id`,
      [SEED.applicant.maria, SEED.product.pl, SEED.productVersion.pl6, SEED.staff.paolo],
    );
    await ctx.ds.query(
      `INSERT INTO activity_history (application_id, actor_id, actor_name, actor_role, action, from_status, to_status)
       VALUES ($1, $2, 'Paolo Tan', 'LOAN_OFFICER', 'Application submitted', NULL, 'SUBMITTED')`,
      [id, SEED.staff.paolo],
    );
    return id;
  }

  beforeAll(async () => {
    process.env.BUREAU_TIMEOUT_MS = String(TIMEOUT_MS);
    delete process.env.BUREAU_MODE;
    ctx = await createTestApp();
    officer = await tokenFor(ctx, SEED.staff.paolo);
    leo = await tokenFor(ctx, SEED.staff.leo);
  });
  beforeEach(async () => {
    await resetCases(ctx.ds);
    await setMode('NORMAL').expect(200);
  });
  afterAll(async () => {
    delete process.env.BUREAU_TIMEOUT_MS;
    await ctx.app.close();
  });

  describe('Decision runs on submission', () => {
    it('F1 auto-approve', async () => {
      const res = await create(SEED.applicant.maria, 150_000, 24).expect(201);
      expect(res.body.status).toBe('APPROVED');
      expect(res.body.decision).toMatchObject({ outcome: 'APPROVE', score: 746, grade: 'A', reasons: [] });
    });

    it('F2 thin file refers', async () => {
      const res = await create(SEED.applicant.joel, 200_000, 36).expect(201);
      expect(res.body.status).toBe('REFERRED');
      expect(res.body.decision).toMatchObject({ outcome: 'REFER', score: 612, grade: 'C' });
      expect(codes(res.body.decision).sort()).toEqual(['REF_GREY_ZONE', 'REF_THIN_FILE']);
    });

    it('Sanctions knockout declines', async () => {
      const res = await create(SEED.applicant.sanctions, 50_000, 12).expect(201);
      expect(res.body.status).toBe('DECLINED');
      expect(codes(res.body.decision)).toEqual(['KO_SANCTIONS']);
      expect(res.body.decision.score).toBeNull();
    });

    it('Above auto-approve limit refers', async () => {
      const res = await create(SEED.applicant.aboveLimit, 400_000, 36).expect(201);
      expect(res.body.status).toBe('REFERRED');
      expect(res.body.decision).toMatchObject({ score: 705, grade: 'B' });
      expect(codes(res.body.decision)).toEqual(['REF_ABOVE_AUTO_LIMIT']);
    });

    it('Decision fails after the application is saved', async () => {
      const failing = await createTestApp((b) =>
        b.overrideProvider(CREDIT_BUREAU).useValue({
          getFile: async () => {
            throw new Error('decision dependency exploded');
          },
        }),
      );
      try {
        const token = await tokenFor(failing, SEED.staff.paolo);
        const res = await failing
          .http()
          .post('/applications')
          .set(auth(token))
          .send(await applicationBody(failing, token))
          .expect(201);
        expect(res.body.status).toBe('SUBMITTED');
        expect(res.body.decision).toBeNull();
        const [{ n }] = await failing.ds.query('SELECT count(*)::int AS n FROM decision_record');
        expect(n).toBe(0);
        const history = (await failing.http().get(`/applications/${res.body.id}`).set(auth(token)).expect(200)).body.history;
        expect(history.map((h: { action: string }) => h.action)).toEqual(['Application submitted']);
      } finally {
        await failing.app.close();
      }
    });
  });

  describe('Bureau outage never declines', () => {
    it('Outage refers', async () => {
      await setMode('OUTAGE').expect(200);
      const res = await create(SEED.applicant.maria, 150_000, 24).expect(201);
      expect(res.body.status).toBe('REFERRED');
      expect(codes(res.body.decision)).toContain('BUREAU_UNAVAILABLE');
      expect(res.body.decision.score).toBeNull();
      expect(res.body.decision.inputSnapshot.bureau).toEqual({ status: 'UNAVAILABLE', kind: 'OUTAGE' });
    });

    it('Timeout refers within the bureau timeout plus 500 ms', async () => {
      await setMode('TIMEOUT').expect(200);
      const started = Date.now();
      const res = await create(SEED.applicant.maria, 150_000, 24).expect(201);
      const elapsed = Date.now() - started;
      expect(res.body.status).toBe('REFERRED');
      expect(codes(res.body.decision)).toContain('BUREAU_UNAVAILABLE');
      expect(elapsed).toBeGreaterThanOrEqual(TIMEOUT_MS - 5);
      expect(elapsed).toBeLessThanOrEqual(TIMEOUT_MS + 500);
    });

    it('Knockout during outage still declines', async () => {
      await setMode('OUTAGE').expect(200);
      const res = await create(SEED.applicant.sanctions, 50_000, 12).expect(201);
      expect(res.body.status).toBe('DECLINED');
      expect(codes(res.body.decision)).toEqual(['KO_SANCTIONS']);
    });
  });

  describe('Decision record is complete', () => {
    it('Record shown with the case', async () => {
      const created = (await create(SEED.applicant.maria, 150_000, 24).expect(201)).body;
      for (const staffId of Object.values(SEED.staff).filter((s) => s !== SEED.staff.leo && s !== SEED.staff.celia)) {
        const { decision } = await view(created.id, await tokenFor(ctx, staffId));
        expect(decision.id).toBe(`DR-${created.reference}-01`);
        expect(decision).toMatchObject({
          ruleSetVersion: 'v4',
          scorecardVersion: 'PL-Score 3.2',
          productConfigVersion: 'v6',
        });
        expect(Number.isInteger(decision.probabilityOfDefaultBp)).toBe(true);
        expect(decision.ruleResults.length).toBeGreaterThan(0);
        expect(decision.inputSnapshot.application).toEqual({ amountCentavos: 15000000, tenorMonths: 24 });
      }
    });

    it('Money in the snapshot is integer centavos', async () => {
      const { decision } = (await create(SEED.applicant.maria, 150_000, 24).expect(201)).body;
      const s = decision.inputSnapshot;
      for (const n of [
        s.application.amountCentavos, s.product.autoApproveLimitCentavos, s.applicant.declaredMonthlyIncomeCentavos,
        s.applicant.verifiedMonthlyIncomeCentavos, s.applicant.existingMonthlyObligationsCentavos,
      ]) {
        expect(Number.isSafeInteger(n)).toBe(true);
      }
    });

    it('Reproducible', async () => {
      for (const [applicant, amount, tenor] of [
        [SEED.applicant.maria, 150_000, 24],
        [SEED.applicant.joel, 200_000, 36],
        [SEED.applicant.sanctions, 50_000, 12],
      ] as const) {
        const { id } = (await create(applicant, amount, tenor).expect(201)).body;
        const stored = await ctx.ds.getRepository(DecisionRecord).findOneByOrFail({ applicationId: id });
        const rerun = decide(stored.inputSnapshot);
        expect(rerun.outcome).toBe(stored.outcome);
        expect(rerun.score?.score ?? null).toBe(stored.score);
        expect(rerun.score?.grade ?? null).toBe(stored.grade);
        expect(rerun.ruleResults).toEqual(stored.ruleResults);
        expect(rerun.reasons).toEqual(stored.reasons);
        expect(rerun.versions).toEqual({
          ruleSet: stored.ruleSetVersion, scorecard: stored.scorecardVersion, productConfig: stored.productConfigVersion,
        });
      }
    });
  });

  describe('Decision record is append-only', () => {
    it('No mutation endpoints', async () => {
      const { id, decision } = (await create(SEED.applicant.maria, 150_000, 24).expect(201)).body;
      for (const method of ['put', 'patch', 'delete'] as const) {
        const res = await (ctx.http() as any)[method](`/applications/${id}/decision`).set(auth(officer));
        expect([404, 405]).toContain(res.status);
      }
      expect((await view(id)).decision).toEqual(decision);
      expect(await records()).toBe(1);
    });

    it('Database rejects edits', async () => {
      const { id } = (await create(SEED.applicant.maria, 150_000, 24).expect(201)).body;
      await expect(ctx.ds.query(`UPDATE decision_record SET outcome = 'DECLINE' WHERE application_id = $1`, [id])).rejects.toThrow(
        /append-only/,
      );
      await expect(ctx.ds.query(`DELETE FROM decision_record WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
      expect(await records()).toBe(1);
    });

    it('At most one record per application', async () => {
      const { id } = (await create(SEED.applicant.maria, 150_000, 24).expect(201)).body;
      const stored = await ctx.ds.getRepository(DecisionRecord).findOneByOrFail({ applicationId: id });
      await expect(
        ctx.ds.query(
          `INSERT INTO decision_record (id, application_id, outcome, rule_set_version, scorecard_version,
             product_config_version, rule_results, reasons, triggers, input_snapshot)
           VALUES ('DR-DUP-01', $1, 'APPROVE', 'v4', 'x', 'v6', '[]', '[]', '[]', '{}')`,
          [stored.applicationId],
        ),
      ).rejects.toThrow(/unique|duplicate/i);
    });
  });

  describe('Safe decision retry', () => {
    it('Retry after failed first attempt', async () => {
      const id = await insertUndecided();
      const res = await ctx.http().post(`/applications/${id}/decision`).set(auth(officer)).expect(201);
      expect(res.body).toMatchObject({ outcome: 'APPROVE', score: 746 });
      expect((await view(id)).application.status).toBe('APPROVED');
      expect(await records()).toBe(1);
    });

    it('Repeat returns the original, even when concurrent', async () => {
      const created = (await create(SEED.applicant.maria, 150_000, 24).expect(201)).body;
      const calls = await Promise.all(
        [1, 2].map(() => ctx.http().post(`/applications/${created.id}/decision`).set(auth(officer))),
      );
      for (const r of calls) {
        expect(r.status).toBe(200);
        expect(r.body).toEqual(JSON.parse(JSON.stringify(created.decision)));
      }
      expect(await records()).toBe(1);
    });

    it('Concurrent first attempts create one record', async () => {
      const id = await insertUndecided();
      const calls = await Promise.all(
        [1, 2].map(() => ctx.http().post(`/applications/${id}/decision`).set(auth(officer))),
      );
      expect(calls.map((c) => c.status).sort()).toEqual([200, 201]);
      expect(calls[0].body.id).toBe(calls[1].body.id);
      expect(await records()).toBe(1);
      const history = (await view(id)).history;
      expect(history.map((h: { action: string }) => h.action)).toEqual(['Application submitted', 'Automated decision: APPROVE']);
    });

    it('Unknown application', async () => {
      await ctx.http().post('/applications/99999999-0000-4000-8000-000000000000/decision').set(auth(officer)).expect(404);
    });

    it.each([
      ['approver', SEED.staff.rina],
      ['loan operations', SEED.staff.marco],
      ['loan operations supervisor', SEED.staff.ella],
    ])('Any non-officer role is refused (%s)', async (_l, userId) => {
      const id = await insertUndecided();
      const res = await ctx.http().post(`/applications/${id}/decision`).set(auth(await tokenFor(ctx, userId))).expect(403);
      expect(res.body).toMatchObject({ status: 403, title: 'Forbidden' });
      expect(await records()).toBe(0);
    });
  });

  describe('Decision is recorded in case history', () => {
    it('History after submit', async () => {
      const { id } = (await create(SEED.applicant.joel, 200_000, 36).expect(201)).body;
      const { history } = await view(id);
      expect(history).toHaveLength(2);
      expect(history[0]).toMatchObject({ action: 'Application submitted', actorName: 'Paolo Tan' });
      expect(history[1]).toMatchObject({
        action: 'Automated decision: REFER',
        actorName: 'Decision engine',
        actorRole: 'SYSTEM',
        fromStatus: 'SUBMITTED',
        toStatus: 'REFERRED',
      });
    });

    it('All or nothing', async () => {
      await ctx.ds.query(`
        CREATE FUNCTION test_fail_decision_insert() RETURNS trigger AS $$
        BEGIN RAISE EXCEPTION 'injected decision_record failure'; END; $$ LANGUAGE plpgsql`);
      await ctx.ds.query(`CREATE TRIGGER test_fail_decision BEFORE INSERT ON decision_record
        FOR EACH ROW EXECUTE FUNCTION test_fail_decision_insert()`);
      try {
        const res = await create(SEED.applicant.maria, 150_000, 24).expect(201);
        expect(res.body.status).toBe('SUBMITTED');
        expect(res.body.decision).toBeNull();
        expect((await view(res.body.id)).history.map((h: { action: string }) => h.action)).toEqual(['Application submitted']);
        expect(await records()).toBe(0);
      } finally {
        await ctx.ds.query(`DROP TRIGGER test_fail_decision ON decision_record`);
        await ctx.ds.query(`DROP FUNCTION test_fail_decision_insert`);
      }
    });
  });

  describe('Seeded demo cases', () => {
    const expected: Record<string, [string, number | null, string | null, string[]]> = {
      'Maria Santos': ['APPROVE', 746, 'A', []],
      'Joel Reyes': ['REFER', 612, 'C', ['REF_GREY_ZONE', 'REF_THIN_FILE']],
      'Carlos Mendoza': ['DECLINE', null, null, ['KO_SANCTIONS']],
      'Ana Villanueva': ['REFER', 668, 'C', ['REF_DTI', 'REF_GREY_ZONE']],
      'Ramon Cruz': ['REFER', 684, 'C', ['REF_GREY_ZONE']],
      'Liza Fernandez': ['REFER', 705, 'B', ['REF_ABOVE_AUTO_LIMIT']],
      // The two cases the officer moved on after the referral (INFO_REQUESTED and WITHDRAWN) were referred first.
      'Teresa Lim': ['REFER', 612, 'C', ['REF_GREY_ZONE', 'REF_THIN_FILE']],
      'Noel Garcia': ['REFER', 684, 'C', ['REF_GREY_ZONE']],
    };

    it('Seeded outcomes, then idempotent seed', async () => {
      const apps = ctx.app.get(ApplicationService);
      await seedDemoCases(ctx.ds, apps);
      const list = (await ctx.http().get('/applications').set(auth(officer)).expect(200)).body;
      expect(list).toHaveLength(8);
      for (const a of list) {
        const { decision, history } = await view(a.id);
        const [outcome, score, grade, reasons] = expected[a.applicant.fullName];
        expect({ outcome: decision.outcome, score: decision.score, grade: decision.grade }).toEqual({ outcome, score, grade });
        expect(codes(decision).sort()).toEqual(reasons);
        expect(history[0]).toMatchObject({ actorName: 'Paolo Tan' });
      }
      await seedDemoCases(ctx.ds, apps);
      expect((await ctx.http().get('/applications').set(auth(officer)).expect(200)).body).toHaveLength(8);
      expect(await records()).toBe(8);
    });
  });
});

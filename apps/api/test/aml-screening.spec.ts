import { randomUUID } from 'crypto';
import { createApplicationWithDocs, createTestApp, resetCases, SEED, signOffer, TestCtx, tokenFor } from './helpers';

describe('aml-screening-simulator', () => {
  let ctx: TestCtx;
  let leo: string;
  let paolo: string;
  let rina: string;
  let jose: string;
  let marco: string;
  let ella: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const pesos = (n: number) => n * 100;

  const setScreening = (mode: string) => ctx.http().put('/simulators/aml-screening').set(auth(leo)).send({ mode });
  const setBureau = (mode: string) => ctx.http().put('/simulators/credit-bureau').set(auth(leo)).send({ mode }).expect(200);
  const submit = async (applicantId: string = SEED.applicant.maria, amount = 150_000, tenor = 24) =>
    (await createApplicationWithDocs(ctx, paolo, { applicantId, amount: pesos(amount), tenorMonths: tenor })).body;
  const view = async (id: string) => (await ctx.http().get(`/applications/${id}`).set(auth(paolo)).expect(200)).body;
  const decision = async (id: string) =>
    (await ctx.ds.query('SELECT * FROM decision_record WHERE application_id = $1', [id]))[0];
  const rescreen = (id: string, token = paolo) => ctx.http().post(`/applications/${id}/screening`).set(auth(token));
  const clear = (id: string, note: string | undefined, token = paolo) =>
    ctx.http().post(`/applications/${id}/screening/manual-clearance`).set(auth(token)).send(note === undefined ? {} : { note });
  const recommend = (id: string) =>
    ctx.http().post(`/applications/${id}/recommendation`).set(auth(paolo)).send({ action: 'APPROVE', reasonCode: 'RR_INCOME_VERIFIED' });
  const approve = (id: string, token = rina) =>
    ctx.http().post(`/applications/${id}/approval`).set(auth(token)).send({ action: 'APPROVE' });
  const decline = (id: string, token = rina) =>
    ctx.http().post(`/applications/${id}/approval`).set(auth(token)).send({ action: 'DECLINE', note: 'Sanctions match on re-screen' });
  const count = async (table: string, where = 'true', params: unknown[] = []) =>
    (await ctx.ds.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`, params))[0].n as number;
  const setMatch = (applicantId: string, match: boolean) =>
    ctx.ds.query('UPDATE applicant SET sanctions_match = $2 WHERE id = $1', [applicantId, match]);

  /** Maria submitted while screening is down: REFERRED with AML_UNAVAILABLE, held. */
  const heldCase = async () => {
    await setScreening('OUTAGE').expect(200);
    const app = await submit();
    await setScreening('NORMAL').expect(200);
    return app.id as string;
  };
  /** The held case, recommended for approval by Paolo: PENDING_APPROVAL. */
  const heldPending = async () => {
    const id = await heldCase();
    await recommend(id).expect(200);
    return id;
  };

  beforeAll(async () => {
    delete process.env.AML_SCREENING_MODE;
    process.env.SCREENING_TIMEOUT_MS = '300';
    ctx = await createTestApp();
    [leo, paolo, rina, jose, marco, ella] = await Promise.all(
      [SEED.staff.leo, SEED.staff.paolo, SEED.staff.rina, SEED.staff.jose, SEED.staff.marco, SEED.staff.ella].map((id) => tokenFor(ctx, id)),
    );
  });
  beforeEach(async () => {
    await resetCases(ctx.ds);
    await setScreening('NORMAL').expect(200);
    await setBureau('NORMAL');
  });
  afterEach(async () => {
    await setMatch(SEED.applicant.maria, false);
  });
  afterAll(async () => {
    delete process.env.SCREENING_TIMEOUT_MS;
    await ctx.app.close();
  });

  describe('Screening switch endpoint', () => {
    it('Default mode is NORMAL', async () => {
      expect((await ctx.http().get('/simulators/aml-screening').set(auth(leo)).expect(200)).body).toEqual({ mode: 'NORMAL' });
    });

    it('Leo sets outage, audited once', async () => {
      await setScreening('OUTAGE').expect(200);
      expect((await ctx.http().get('/simulators/aml-screening').set(auth(leo))).body).toEqual({ mode: 'OUTAGE' });
      await setScreening('OUTAGE').expect(200);
      const rows = await ctx.ds.query(`SELECT from_value, to_value FROM admin_audit WHERE target = 'aml-screening'`);
      expect(rows).toEqual([{ from_value: 'NORMAL', to_value: 'OUTAGE' }]);
    });

    it('Other roles refused', async () => {
      const res = await ctx.http().put('/simulators/aml-screening').set(auth(paolo)).send({ mode: 'OUTAGE' }).expect(403);
      expect(res.body).toMatchObject({ status: 403 });
      await ctx.http().get('/simulators/aml-screening').set(auth(rina)).expect(403);
      await ctx.http().get('/simulators/aml-screening').expect(401);
      expect((await ctx.http().get('/simulators/aml-screening').set(auth(leo))).body).toEqual({ mode: 'NORMAL' });
    });

    it('Unknown mode', async () => {
      const res = await setScreening('BROKEN').expect(400);
      expect(res.body).toMatchObject({ status: 400 });
      expect((await ctx.http().get('/simulators/aml-screening').set(auth(leo))).body).toEqual({ mode: 'NORMAL' });
    });
  });

  describe('Console and status', () => {
    it('Listed with fallback, after the bureau', async () => {
      const res = await ctx.http().get('/admin/integrations').set(auth(leo)).expect(200);
      const keys = res.body.adapters.map((a: { key: string }) => a.key);
      expect(keys.indexOf('aml-screening')).toBe(keys.indexOf('credit-bureau') + 1);
      expect(res.body.adapters.find((a: { key: string }) => a.key === 'aml-screening')).toMatchObject({
        category: 'KYC / AML',
        providerMode: 'SIMULATED',
        fallback: 'Route to manual review',
        awaitingCount: 0,
      });
    });

    it('Officer sees the outage; all healthy shows nothing', async () => {
      expect((await ctx.http().get('/integrations/status').set(auth(paolo)).expect(200)).body).toEqual([]);
      await setScreening('OUTAGE').expect(200);
      const res = await ctx.http().get('/integrations/status').set(auth(paolo)).expect(200);
      expect(res.body).toEqual([
        {
          key: 'aml-screening',
          label: 'KYC / AML',
          mode: 'OUTAGE',
          banner: 'AML screening unavailable. New applications are routed to manual review and are never auto-approved.',
        },
      ]);
      await ctx.http().get('/integrations/status').set(auth(leo)).expect(200);
      await ctx.http().get('/integrations/status').expect(401);
    });
  });

  describe('Decision with screening', () => {
    it('Outage refers Maria with AML_UNAVAILABLE, logs the calls and stores the result', async () => {
      const id = await heldCase();
      expect((await view(id)).application.status).toBe('REFERRED');
      const d = await decision(id);
      expect(d.outcome).toBe('REFER');
      expect(d.triggers).toEqual(['AML_UNAVAILABLE']);
      expect(d.score).toBe(746);
      expect(d.input_snapshot.screening).toEqual({ status: 'UNAVAILABLE', kind: 'OUTAGE' });
      expect(d.input_snapshot.applicant.sanctionsMatch).toBeNull();
      expect(await count('integration_call', `service = 'aml-screening' AND outcome = 'OUTAGE' AND application_id = $1`, [id])).toBe(3);
      expect(await count('screening_check', `application_id = $1 AND stage = 'DECISION' AND status = 'UNAVAILABLE'`, [id])).toBe(1);
    });

    it('Healthy screen: Maria approves as before; Carlos still declines', async () => {
      const m = await submit();
      expect((await view(m.id)).application.status).toBe('APPROVED');
      expect((await decision(m.id)).input_snapshot.screening).toEqual({ status: 'OK', match: false });
      const c = await submit(SEED.applicant.sanctions, 50_000, 12);
      expect((await decision(c.id)).reasons.map((r: { code: string }) => r.code)).toEqual(['KO_SANCTIONS']);
    });
  });

  describe('Approval requires a completed screen', () => {
    it('Held case cannot be approved; decline still works', async () => {
      const id = await heldPending();
      const res = await approve(id).expect(422);
      expect(res.body).toMatchObject({ reason: 'SCREENING_REQUIRED', hint: 'Re-run AML screening or record a manual clearance.' });
      expect((await view(id)).application.status).toBe('PENDING_APPROVAL');
      await decline(id).expect(200);
    });

    it('Re-run while still down keeps the hold', async () => {
      const id = await heldCase();
      await setScreening('OUTAGE').expect(200);
      const res = await rescreen(id).expect(201);
      expect(res.body).toMatchObject({ stage: 'RESCREEN', status: 'UNAVAILABLE' });
      expect((await view(id)).history.map((h: { action: string }) => h.action)).toContain('AML screening re-run: unavailable');
      const s = (await ctx.http().get(`/applications/${id}/screening`).set(auth(paolo)).expect(200)).body;
      expect(s.hold).toBe('AWAITING_SCREENING');
    });

    it('Held cases listed, approved after a clear re-screen', async () => {
      const id = await heldPending();
      const listed = await ctx.http().get('/applications?awaiting=aml-screening').set(auth(paolo)).expect(200);
      expect(listed.body.map((a: { id: string }) => a.id)).toEqual([id]);
      const console = await ctx.http().get('/admin/integrations').set(auth(leo)).expect(200);
      expect(console.body.adapters.find((a: { key: string }) => a.key === 'aml-screening').awaitingCount).toBe(1);

      const res = await rescreen(id, rina).expect(201);
      expect(res.body).toMatchObject({ status: 'OK', match: false, actorName: 'Rina Aquino' });
      expect((await view(id)).application.status).toBe('PENDING_APPROVAL');
      expect((await ctx.http().get('/applications?awaiting=aml-screening').set(auth(paolo))).body).toEqual([]);
      await approve(id).expect(200);
      expect((await view(id)).application.status).toBe('APPROVED');
    });

    it('Match blocks approval; it cannot be cleared by hand; decline works', async () => {
      const id = await heldPending();
      await setMatch(SEED.applicant.maria, true);
      expect((await rescreen(id).expect(201)).body).toMatchObject({ status: 'OK', match: true });
      expect((await approve(id).expect(422)).body.reason).toBe('SANCTIONS_MATCH');
      await clear(id, 'Checked the UN list by hand', rina).expect(409);
      expect(await count('screening_check', `stage = 'MANUAL_CLEARANCE'`)).toBe(0);
      await decline(id).expect(200);
    });

    it('Manual clearance: note required; the clearer cannot approve, another approver can', async () => {
      const id = await heldPending();
      await clear(id, undefined).expect(400);
      await clear(id, 'short').expect(400);
      expect(await count('screening_check', `stage = 'MANUAL_CLEARANCE'`)).toBe(0);

      const res = await clear(id, 'Checked OFAC SDN and UN lists by hand: no match', rina).expect(201);
      expect(res.body).toMatchObject({ stage: 'MANUAL_CLEARANCE', status: 'OK', match: false, actorName: 'Rina Aquino' });
      expect((await view(id)).history.map((h: { action: string }) => h.action)).toContain(
        'AML manual clearance recorded: Checked OFAC SDN and UN lists by hand: no match',
      );
      expect((await approve(id, rina).expect(422)).body.reason).toBe('SAME_PERSON_CLEARANCE');
      await approve(id, jose).expect(200);
    });

    it('Nothing to clear on a screened case', async () => {
      const id = await heldCase();
      await rescreen(id).expect(201);
      await clear(id, 'Checked the lists by hand').expect(409);
    });

    it('Other roles and statuses refused', async () => {
      const id = await heldCase();
      await rescreen(id, marco).expect(403);
      await clear(id, 'Checked the lists by hand', ella).expect(403);
      await rescreen(id, leo).expect(403);
      const approved = await submit();
      await rescreen(approved.id).expect(409);
    });

    it('Committee path is gated', async () => {
      await setBureau('OUTAGE');
      const id = await heldCase();
      await setBureau('NORMAL');
      await recommend(id).expect(200);
      await ctx.http().post(`/applications/${id}/committee`).set(auth(rina)).send({ note: 'No bureau score; needs committee' }).expect(200);
      const res = await ctx.http().post(`/applications/${id}/committee/votes`).set(auth(jose)).send({ vote: 'APPROVE' }).expect(422);
      expect(res.body.reason).toBe('SCREENING_REQUIRED');
      expect(await count('committee_vote')).toBe(0);
    });

    it('A case with no screening check is not held', async () => {
      const id = await heldPending();
      await ctx.ds.query('TRUNCATE screening_check');
      await approve(id).expect(200);
    });
  });

  describe('Screening before disbursement', () => {
    const prepare = (id: string) => ctx.http().post(`/applications/${id}/booking`).set(auth(marco)).set('Idempotency-Key', randomUUID());
    const confirm = (id: string) =>
      ctx.http().post(`/applications/${id}/booking/check`).set(auth(ella)).set('Idempotency-Key', randomUUID()).send({ action: 'CONFIRM' });
    const prepared = async () => {
      const app = await submit();
      await signOffer(ctx, app.id); // booking starts only from a signed offer
      await prepare(app.id).expect(200);
      return app.id as string;
    };

    it('Outage before disbursement, then retry after restore', async () => {
      const id = await prepared();
      await setScreening('OUTAGE').expect(200);
      const fail = await confirm(id).expect(503);
      expect(fail.body.detail).toBe('Booking failed: AML screening unavailable.');
      expect(await count('loan_account')).toBe(0);
      const v = await view(id);
      expect(v.application.status).toBe('PENDING_CHECKER');
      expect(v.bookingRequest.lastError).toBe('AML screening unavailable');

      await setScreening('NORMAL').expect(200);
      const ok = await confirm(id).expect(200);
      expect(ok.body.application.status).toBe('DISBURSED');
      expect(await count('loan_account')).toBe(1);
      expect(await count('disbursement')).toBe(1);
      expect(await count('screening_check', `stage = 'PRE_DISBURSEMENT'`)).toBe(2);
    });

    it('Match before disbursement moves no money', async () => {
      const id = await prepared();
      await setMatch(SEED.applicant.maria, true);
      const res = await confirm(id).expect(422);
      expect(res.body.reason).toBe('SANCTIONS_MATCH');
      expect(await count('loan_account')).toBe(0);
      expect(await count('disbursement')).toBe(0);
      expect((await view(id)).history.map((h: { action: string }) => h.action)).toContain(
        'Booking stopped: sanctions match before disbursement',
      );
    });
  });
});

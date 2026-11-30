import { randomUUID } from 'crypto';
import { createApplicationWithDocs, createTestApp, resetCases, SEED, signOffer, TestCtx, tokenFor } from './helpers';

describe('booking-workspace', () => {
  let ctx: TestCtx;
  let paolo: string;
  let rina: string;
  let marco: string;
  let ella: string;
  let leo: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const key = () => randomUUID();

  const setMode = (mode: string) => ctx.http().put('/simulators/core-banking').set(auth(leo)).send({ mode }).expect(200);
  /** Maria, auto-approved, then accepted and signed: booking needs SIGNED. */
  const maria = async () => {
    const id = (await createApplicationWithDocs(ctx, paolo)).body.id as string;
    await signOffer(ctx, id);
    return id;
  };
  const prepare = (id: string, token = marco) => ctx.http().post(`/applications/${id}/booking`).set(auth(token)).set('Idempotency-Key', key());
  const check = (id: string, body: object = { action: 'CONFIRM' }, token = ella) =>
    ctx.http().post(`/applications/${id}/booking/check`).set(auth(token)).set('Idempotency-Key', key()).send(body);
  const view = async (id: string, token = marco) => (await ctx.http().get(`/applications/${id}`).set(auth(token)).expect(200)).body;
  const workspace = async (token = ella) => (await ctx.http().get('/booking/workspace').set(auth(token)).expect(200)).body;
  const n = async (table: string) => (await ctx.ds.query(`SELECT count(*)::int AS n FROM ${table}`))[0].n as number;
  const item = (body: { bookingChecklist: { items: { code: string }[] } }, code: string) =>
    body.bookingChecklist.items.find((i) => i.code === code);

  beforeAll(async () => {
    ctx = await createTestApp();
    leo = await tokenFor(ctx, SEED.staff.leo);
    [paolo, rina, marco, ella] = await Promise.all(
      [SEED.staff.paolo, SEED.staff.rina, SEED.staff.marco, SEED.staff.ella].map((id) => tokenFor(ctx, id)),
    );
  });
  beforeEach(async () => {
    await resetCases(ctx.ds);
    await setMode('NORMAL');
  });
  afterAll(async () => {
    await setMode('NORMAL');
    await ctx.app.close();
  });

  describe('Booking checklist', () => {
    it('Complete checklist', async () => {
      const id = await maria();
      const body = await view(id);
      expect(body.bookingChecklist.readyToPrepare).toBe(true);
      for (const code of ['APPROVED_TERMS', 'DECISION_RECORD', 'REQUIRED_DOCUMENTS']) expect(item(body, code)).toMatchObject({ passed: true });
      expect(item(body, 'APPROVED_TERMS')!).toMatchObject({ detail: '₱150,000.00 / 24 months · grade A' });
      expect(item(body, 'DIFFERENT_CHECKER')).toBeUndefined();
    });

    it('Missing document named but not blocking', async () => {
      const id = await maria();
      await ctx.ds.query(`UPDATE document SET application_id = NULL WHERE application_id = $1 AND type = 'PAYSLIP'`, [id]);
      const body = await view(id);
      expect(body.bookingChecklist.readyToPrepare).toBe(true);
      expect(item(body, 'REQUIRED_DOCUMENTS')).toMatchObject({ passed: true });
      expect((item(body, 'REQUIRED_DOCUMENTS') as unknown as { detail: string }).detail).toContain('Payslip (latest month)');
    });

    it('Preparer sees the checker item', async () => {
      const id = await maria();
      await prepare(id).expect(200);
      const asMarco = await view(id, marco);
      expect(item(asMarco, 'DIFFERENT_CHECKER')).toMatchObject({ passed: false, detail: 'Prepared by Marco Bautista' });
      const asElla = await view(id, ella);
      expect(item(asElla, 'DIFFERENT_CHECKER')).toMatchObject({ passed: true });
      // Frozen terms still count as approved terms once the case has left APPROVED.
      expect(item(asElla, 'APPROVED_TERMS')).toMatchObject({ passed: true });
    });
  });

  describe('Workspace lists', () => {
    /** One case in each list: ready (a), waiting (b), exception (c), disbursed (d). */
    async function fourCases() {
      const d = await maria();
      await prepare(d).expect(200);
      await check(d).expect(200);
      const c = await maria();
      await prepare(c).expect(200);
      await setMode('OUTAGE');
      await check(c).expect(503);
      await setMode('NORMAL');
      const b = await maria();
      await prepare(b).expect(200);
      const a = await maria();
      return { a, b, c, d };
    }

    it('Cases in each list', async () => {
      const { a, b, c, d } = await fourCases();
      const w = await workspace(marco);
      expect(w.readyToBook.map((r: { applicationId: string }) => r.applicationId)).toEqual([a]);
      expect(w.waitingForChecker.map((r: { applicationId: string }) => r.applicationId)).toEqual([b]);
      expect(w.exceptions.map((r: { applicationId: string }) => r.applicationId)).toEqual([c]);
      expect(w.disbursed.map((r: { applicationId: string }) => r.applicationId)).toEqual([d]);
      expect(w.counts).toEqual({ readyToBook: 1, waitingForChecker: 1, exceptions: 1, disbursedToday: 1 });
      expect(w.readyToBook[0]).toMatchObject({ applicantName: 'Maria Santos', amount: 15000000, tenorMonths: 24, grade: 'A', booking: null });
      expect(w.waitingForChecker[0].booking).toMatchObject({ preparedBy: { name: 'Marco Bautista' }, lastError: null });
      expect(w.exceptions[0].booking.lastError).toContain('core banking unavailable');
      expect(w.disbursed[0]).toMatchObject({ amount: 15000000 });
      expect(w.disbursed[0].accountNumber).toBeTruthy();
      expect(w.disbursed[0].disbursementReference).toBeTruthy();
    });

    it('Confirm in flight', async () => {
      const id = await maria();
      await prepare(id).expect(200);
      await ctx.ds.query(`UPDATE booking_request SET status = 'CONFIRMING', attempt_started_at = now() WHERE application_id = $1`, [id]);
      const w = await workspace(ella);
      expect(w.waitingForChecker.map((r: { applicationId: string }) => r.applicationId)).toEqual([id]);
      expect(w.exceptions).toEqual([]);
    });

    it('Reconciliation', async () => {
      await fourCases();
      const w = await workspace(ella);
      expect(w.reconciliation).toEqual({ sentToCore: 2, accountsConfirmed: 1, openExceptions: 1, duplicateAccounts: 0 });
    });

    it('Other roles refused', async () => {
      for (const t of [paolo, rina]) {
        const res = await ctx.http().get('/booking/workspace').set(auth(t)).expect(403);
        expect(res.body).toMatchObject({ status: 403 });
      }
      await ctx.http().get('/booking/workspace').expect(401);
    });

    it('Retry from exceptions', async () => {
      const id = await maria();
      await prepare(id).expect(200);
      await setMode('OUTAGE');
      await check(id).expect(503);
      expect((await workspace()).exceptions).toHaveLength(1);
      await setMode('NORMAL');
      await check(id).expect(200);
      const w = await workspace();
      expect(w.exceptions).toEqual([]);
      expect(w.disbursed.map((r: { applicationId: string }) => r.applicationId)).toEqual([id]);
      expect(await n('loan_account')).toBe(1);
      expect(await n('disbursement')).toBe(1);
    });
  });
});

import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import {
  Application, BookingRequest, BusinessClock, COLLECTIONS_SEED, InstallmentRow, LoanAccount, seedCollections, seedEdwinContacts,
} from '@wb-lending/base';
import { createTestApp, resetCases, SEED, TestCtx, tokenFor } from './helpers';

/** LND-CLX-008: loan write-off (openspec change write-off). */
describe('loan write-off', () => {
  let ctx: TestCtx;
  let jun: string;
  let rina: string;
  let paolo: string;
  let leo: string; // simulator switches are tenant-admin only
  const TODAY = '2026-11-29';
  const manila = (date: string, hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return new Date(Date.parse(`${date}T00:00:00Z`) + (h * 60 + m - 8 * 60) * 60_000).toISOString();
  };
  const plusDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const setClock = (iso: string | null) => ctx.app.get(BusinessClock).set(iso);
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  let arnelId: string;
  let lornaId: string;
  let edwinId: string;
  let seq = 0;

  /** A fresh loan cloned from Edwin's (12 DPD on TODAY) with its own account number. */
  async function cloneLoan(): Promise<{ id: string; applicationId: string }> {
    const ds: DataSource = ctx.ds;
    const loan = await ds.getRepository(LoanAccount).findOneByOrFail({ id: edwinId });
    const app = await ds.getRepository(Application).findOneByOrFail({ id: loan.applicationId });
    const br = await ds.getRepository(BookingRequest).findOneByOrFail({ id: loan.bookingRequestId });
    const installments = await ds.getRepository(InstallmentRow).find({ where: { loanAccountId: edwinId } });
    const { id: _a, ...appRest } = app;
    const newApp = await ds.getRepository(Application).save(ds.getRepository(Application).create({ ...appRest, id: randomUUID() }));
    const { id: _b, ...brRest } = br;
    const newBr = await ds.getRepository(BookingRequest).save(ds.getRepository(BookingRequest).create({ ...brRest, id: randomUUID(), applicationId: newApp.id }));
    const { id: _l, ...loanRest } = loan;
    const newLoan = await ds.getRepository(LoanAccount).save(ds.getRepository(LoanAccount).create({
      ...loanRest, id: randomUUID(), applicationId: newApp.id, bookingRequestId: newBr.id, accountNumber: `LN-96${String(++seq).padStart(3, '0')}`,
    }));
    await ds.getRepository(InstallmentRow).insert(installments.map((i) => ({
      loanAccountId: newLoan.id, number: i.number, dueDate: i.dueDate, principalCentavos: i.principalCentavos,
      interestCentavos: i.interestCentavos, totalCentavos: i.totalCentavos, paidCentavos: i.paidCentavos,
    })));
    return { id: newLoan.id, applicationId: newApp.id };
  }

  beforeAll(async () => {
    ctx = await createTestApp();
    await seedCollections(ctx.ds, TODAY, SEED.staff.marco);
    await seedEdwinContacts(ctx.ds, TODAY, SEED.staff.jun);
    jun = await tokenFor(ctx, SEED.staff.jun);
    rina = await tokenFor(ctx, SEED.staff.rina);
    paolo = await tokenFor(ctx, SEED.staff.paolo);
    leo = await tokenFor(ctx, SEED.staff.leo);
    const byNumber = async (n: string) => (await ctx.ds.getRepository(LoanAccount).findOneByOrFail({ accountNumber: n })).id;
    edwinId = await byNumber('LN-90002');
    lornaId = await byNumber('LN-90003');
    arnelId = await byNumber('LN-90004');
  });
  beforeEach(() => setClock(manila(TODAY, '10:00')));
  afterEach(async () => {
    setClock(null);
    await ctx.http().put('/simulators/core-banking').set(auth(leo)).send({ mode: 'NORMAL' }).expect(200);
    await ctx.ds.query(`UPDATE staff SET approval_limit_centavos = 100000000, allowed_grades = '{A,B,C}' WHERE id = $1`, [SEED.staff.rina]);
  });
  afterAll(async () => {
    setClock(null);
    await resetCases(ctx.ds);
    await ctx.ds.query('DELETE FROM applicant WHERE id = ANY($1)', [Object.values(COLLECTIONS_SEED.applicant)]);
    await ctx.app.close();
  });

  const recommend = (loanId: string, body: unknown = { reason: 'No contact for 90 days' }, token = jun) =>
    ctx.http().post(`/collections/accounts/${loanId}/write-offs`).set(auth(token)).send(body as object);
  const approve = (id: string, token = rina) => ctx.http().post(`/collections/write-offs/${id}/approve`).set(auth(token)).send({});
  const reject = (id: string, body: unknown = { reason: 'Try agency first' }, token = rina) =>
    ctx.http().post(`/collections/write-offs/${id}/reject`).set(auth(token)).send(body as object);
  const recover = (id: string, body: unknown, key: string | null = randomUUID(), token = jun) => {
    const r = ctx.http().post(`/collections/write-offs/${id}/recoveries`).set(auth(token));
    return key ? r.set('Idempotency-Key', key).send(body as object) : r.send(body as object);
  };
  const getReq = async (id: string, token = rina) => (await ctx.http().get(`/collections/write-offs/${id}`).set(auth(token)).expect(200)).body;
  const view = async (id: string) => (await ctx.http().get(`/collections/accounts/${id}`).set(auth(jun)).expect(200)).body;
  const queue = async () => (await ctx.http().get('/collections/queue').set(auth(jun)).expect(200)).body as { loanAccountId: string }[];
  const count90 = async () =>
    ((await ctx.http().get('/collections/summary').set(auth(jun)).expect(200)).body.buckets as { bucket: string; count: number }[])
      .find((b) => b.bucket === '90+')!.count;
  const appOf = async (loanId: string) => (await ctx.ds.getRepository(LoanAccount).findOneByOrFail({ id: loanId })).applicationId;
  const historyOf = async (applicationId: string): Promise<{ action: string; from: string | null; to: string }[]> =>
    ctx.ds.query(
      `SELECT action, from_status AS "from", to_status AS "to" FROM activity_history
        WHERE application_id = $1 AND (action LIKE 'WRITE_OFF_%' OR action = 'RECOVERY_RECORDED') ORDER BY id`, [applicationId],
    );
  /** A clone of Edwin's loan, at `days` DPD by moving the business clock (Edwin is 12 DPD on TODAY). */
  const loanAtDpd = async (days: number) => {
    setClock(manila(plusDays(TODAY, days - 12), '10:00'));
    return cloneLoan();
  };

  // State shared across the ordered Arnel journey.
  let arnelReqId: string;

  describe('Recommend', () => {
    it('Arnel recommended: 201 RECOMMENDED by Jun Ramos, amount = outstanding principal, with a history row', async () => {
      const outstanding = (await view(arnelId)).outstandingPrincipalCentavos;
      expect(outstanding).toBeGreaterThan(0);
      expect(outstanding).toBeLessThan(20_000_000);
      const res = await recommend(arnelId).expect(201);
      expect(res.body).toMatchObject({
        status: 'RECOMMENDED', recommendedByName: 'Jun Ramos', amountCentavos: outstanding, accountNumber: 'LN-90004',
        borrowerName: 'Arnel Pascual', reason: 'No contact for 90 days', recoveredCentavos: 0, remainingCentavos: outstanding, recoveries: [],
      });
      arnelReqId = res.body.id;
      expect((await view(arnelId)).writeOff).toMatchObject({ id: arnelReqId, status: 'RECOMMENDED' });
      expect(await historyOf(await appOf(arnelId))).toEqual([{ action: 'WRITE_OFF_RECOMMENDED', from: null, to: 'RECOMMENDED' }]);
    });

    it('second recommendation gives 422 write-off-open', async () => {
      const res = await recommend(arnelId).expect(422);
      expect(res.body.type).toContain('/problems/write-off-open');
    });

    it('Lorna at 63 DPD gives 422 not-eligible', async () => {
      const res = await recommend(lornaId).expect(422);
      expect(res.body.type).toContain('/problems/not-eligible');
      expect((await view(lornaId)).writeOff).toBeNull();
    });

    it('eligibility edge: 119 DPD gives 422, 120 DPD gives 201', async () => {
      const a = await loanAtDpd(119);
      expect((await view(a.id)).dpd).toBe(119);
      expect((await recommend(a.id).expect(422)).body.type).toContain('/problems/not-eligible');
      const b = await loanAtDpd(120);
      expect((await view(b.id)).dpd).toBe(120);
      await recommend(b.id).expect(201);
    });

    it('an active restructure (REQUESTED, PROPOSED or APPROVED) gives 422 restructure-open', async () => {
      // REQUESTED, via the borrower simulator
      const requested = await loanAtDpd(125);
      await ctx.http().post('/simulators/borrower/restructure-requests').set(auth(paolo)).send({ loanAccountId: requested.id, reason: 'Help' }).expect(201);
      expect((await recommend(requested.id).expect(422)).body.type).toContain('/problems/restructure-open');
      // PROPOSED, by the collector
      const proposed = await cloneLoan();
      await ctx.http().post(`/collections/accounts/${proposed.id}/restructures`).set(auth(jun)).send({ reason: 'Collector', tenorMonths: 12, holiday: false }).expect(201);
      expect((await recommend(proposed.id).expect(422)).body.type).toContain('/problems/restructure-open');
      // APPROVED but not booked: core banking is down at approval time
      const approved = await cloneLoan();
      const rr = (await ctx.http().post(`/collections/accounts/${approved.id}/restructures`).set(auth(jun)).send({ reason: 'Collector', tenorMonths: 12, holiday: false }).expect(201)).body;
      await ctx.http().put('/simulators/core-banking').set(auth(leo)).send({ mode: 'OUTAGE' }).expect(200);
      await ctx.http().post(`/collections/restructures/${rr.id}/approve`).set(auth(rina)).set('Idempotency-Key', randomUUID()).send({}).expect(503);
      expect((await ctx.http().get(`/collections/restructures/${rr.id}`).set(auth(rina)).expect(200)).body.status).toBe('APPROVED');
      expect((await recommend(approved.id).expect(422)).body.type).toContain('/problems/restructure-open');
    });

    it('an empty reason gives 400; an approver and a loan officer get 403', async () => {
      const loan = await loanAtDpd(130);
      await recommend(loan.id, { reason: '   ' }).expect(400);
      await recommend(loan.id, {}).expect(400);
      await recommend(loan.id, undefined, rina).expect(403);
      await recommend(loan.id, undefined, paolo).expect(403);
      await recommend(randomUUID()).expect(404);
    });
  });

  describe('Approve', () => {
    it('Jun approving his own recommendation gives 403 same-maker-checker; a loan officer gets 403; stays RECOMMENDED', async () => {
      expect((await approve(arnelReqId, jun).expect(403)).body.type).toContain('/problems/same-maker-checker');
      await approve(arnelReqId, paolo).expect(403);
      expect((await getReq(arnelReqId)).status).toBe('RECOMMENDED');
    });

    it('above Rina\'s limit gives 403 authority-breach ABOVE_AUTHORITY with the committee hint; stays RECOMMENDED', async () => {
      await ctx.ds.query('UPDATE staff SET approval_limit_centavos = 100 WHERE id = $1', [SEED.staff.rina]);
      const res = await approve(arnelReqId).expect(403);
      expect(res.body.type).toContain('/problems/authority-breach');
      expect(res.body.reason).toBe('ABOVE_AUTHORITY');
      expect(res.body.hint).toBeTruthy();
      expect((await getReq(arnelReqId)).status).toBe('RECOMMENDED');
    });

    it('grade B outside Rina\'s grades gives 403 authority-breach GRADE_NOT_ALLOWED; stays RECOMMENDED', async () => {
      await ctx.ds.query(`UPDATE staff SET allowed_grades = '{A,C}' WHERE id = $1`, [SEED.staff.rina]);
      const res = await approve(arnelReqId).expect(403);
      expect(res.body.type).toContain('/problems/authority-breach');
      expect(res.body.reason).toBe('GRADE_NOT_ALLOWED');
      expect((await getReq(arnelReqId)).status).toBe('RECOMMENDED');
    });

    it('reads: Rina lists RECOMMENDED and sees Arnel with Jun as recommender; a loan officer gets 403', async () => {
      const list = (await ctx.http().get('/collections/write-offs?status=RECOMMENDED').set(auth(rina)).expect(200)).body as { id: string }[];
      expect(list).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: arnelReqId, borrowerName: 'Arnel Pascual', recommendedByName: 'Jun Ramos', amountCentavos: expect.any(Number) }),
      ]));
      await ctx.http().get('/collections/write-offs').set(auth(jun)).expect(200);
      await ctx.http().get('/collections/write-offs?status=NOPE').set(auth(rina)).expect(400);
      await ctx.http().get('/collections/write-offs').set(auth(paolo)).expect(403);
      await ctx.http().get(`/collections/write-offs/${arnelReqId}`).set(auth(paolo)).expect(403);
      await ctx.http().get(`/collections/write-offs/${randomUUID()}`).set(auth(rina)).expect(404);
    });

    it('a recovery on a RECOMMENDED request gives 409', async () => {
      const res = await recover(arnelReqId, { amountCentavos: 100_000, receivedOn: TODAY }).expect(409);
      expect(res.body.type).toContain('/problems/invalid-transition');
    });

    it('Rina approves Arnel: 200 WRITTEN_OFF, gone from the queue, the 90+ count drops by one; approving again gives 409', async () => {
      const before = await count90();
      expect((await queue()).some((r) => r.loanAccountId === arnelId)).toBe(true);
      const res = await approve(arnelReqId).expect(200);
      expect(res.body).toMatchObject({ status: 'WRITTEN_OFF', approvedByName: 'Rina Aquino' });
      expect(res.body.approvedAt).toBeTruthy();
      expect((await queue()).some((r) => r.loanAccountId === arnelId)).toBe(false);
      expect(await count90()).toBe(before - 1);
      expect((await approve(arnelReqId).expect(409)).body.type).toContain('/problems/invalid-transition');
    });

    it('a written-off loan cannot be recommended again (422 write-off-open)', async () => {
      expect((await recommend(arnelId).expect(422)).body.type).toContain('/problems/write-off-open');
    });
  });

  describe('Written-off loan', () => {
    it('logging a contact, recording a promise and creating a restructure each give 422 written-off', async () => {
      const contact = await ctx.http().post(`/collections/accounts/${arnelId}/contacts`).set(auth(jun)).send({ channel: 'CALL', outcome: 'SPOKE' }).expect(422);
      expect(contact.body.type).toContain('/problems/written-off');
      const promise = await ctx.http().post(`/collections/accounts/${arnelId}/promises`).set(auth(jun)).send({ amountCentavos: 100_00, payBy: plusDays(TODAY, 3) }).expect(422);
      expect(promise.body.type).toContain('/problems/written-off');
      const restructure = await ctx.http().post(`/collections/accounts/${arnelId}/restructures`).set(auth(jun)).send({ reason: 'x', tenorMonths: 12, holiday: false }).expect(422);
      expect(restructure.body.type).toContain('/problems/written-off');
      const borrower = await ctx.http().post('/simulators/borrower/restructure-requests').set(auth(paolo)).send({ loanAccountId: arnelId, reason: 'x' }).expect(422);
      expect(borrower.body.type).toContain('/problems/written-off');
      // The loan view still opens, showing the write-off.
      expect((await view(arnelId)).writeOff).toMatchObject({ status: 'WRITTEN_OFF' });
    });
  });

  describe('Reject', () => {
    it('rejected then re-recommended; empty reason 400; rejecting a WRITTEN_OFF request gives 409', async () => {
      const loan = await loanAtDpd(140);
      const first = (await recommend(loan.id).expect(201)).body;
      await reject(first.id, { reason: '' }).expect(400);
      await reject(first.id, undefined, jun).expect(403);
      const res = await reject(first.id).expect(200);
      expect(res.body).toMatchObject({ status: 'REJECTED', rejectedByName: 'Rina Aquino', rejectedReason: 'Try agency first' });
      await recommend(loan.id).expect(201);
      expect(await historyOf(loan.applicationId)).toEqual([
        { action: 'WRITE_OFF_RECOMMENDED', from: null, to: 'RECOMMENDED' },
        { action: 'WRITE_OFF_REJECTED', from: 'RECOMMENDED', to: 'REJECTED' },
        { action: 'WRITE_OFF_RECOMMENDED', from: null, to: 'RECOMMENDED' },
      ]);
      expect((await reject(arnelReqId).expect(409)).body.type).toContain('/problems/invalid-transition');
    });
  });

  describe('Recoveries', () => {
    it('₱15,000 recovery: 201 with recovered and remaining; same key returns the identical response with one row', async () => {
      const amount = (await getReq(arnelReqId)).amountCentavos as number;
      const key = randomUUID();
      const body = { amountCentavos: 1_500_000, receivedOn: TODAY, note: 'Partial settlement' };
      const first = await recover(arnelReqId, body, key).expect(201);
      expect(first.body).toMatchObject({ recoveredCentavos: 1_500_000, remainingCentavos: amount - 1_500_000 });
      expect(first.body.recoveries).toEqual([expect.objectContaining({ amountCentavos: 1_500_000, receivedOn: TODAY, note: 'Partial settlement', recordedByName: 'Jun Ramos' })]);
      const again = await recover(arnelReqId, body, key).expect(201);
      expect(again.body).toEqual(first.body);
      const [{ n }] = await ctx.ds.query('SELECT count(*)::int AS n FROM write_off_recovery WHERE write_off_request_id = $1', [arnelReqId]);
      expect(n).toBe(1);
    });

    it('remaining + 1 centavo gives 422 recovery-exceeds-balance; exactly the remaining is allowed', async () => {
      const remaining = (await getReq(arnelReqId)).remainingCentavos as number;
      const over = await recover(arnelReqId, { amountCentavos: remaining + 1, receivedOn: TODAY }).expect(422);
      expect(over.body.type).toContain('/problems/recovery-exceeds-balance');
      const exact = await recover(arnelReqId, { amountCentavos: remaining, receivedOn: TODAY }).expect(201);
      expect(exact.body.remainingCentavos).toBe(0);
      expect((await recover(arnelReqId, { amountCentavos: 1, receivedOn: TODAY }).expect(422)).body.type).toContain('/problems/recovery-exceeds-balance');
    });

    it('invalid input gives 400 and records nothing; an approver gets 403', async () => {
      const count = async () => Number((await ctx.ds.query('SELECT count(*)::int AS n FROM write_off_recovery'))[0].n);
      const before = await count();
      await recover(arnelReqId, { amountCentavos: 0, receivedOn: TODAY }).expect(400);
      await recover(arnelReqId, { amountCentavos: 15.5, receivedOn: TODAY }).expect(400);
      await recover(arnelReqId, { amountCentavos: 100, receivedOn: TODAY }, null).expect(400);
      await recover(arnelReqId, { amountCentavos: 100, receivedOn: plusDays(TODAY, 1) }).expect(400);
      await recover(arnelReqId, { amountCentavos: 100, receivedOn: '2026-02-30' }).expect(400);
      await recover(arnelReqId, { amountCentavos: 100, receivedOn: TODAY }, randomUUID(), rina).expect(403);
      expect(await count()).toBe(before);
    });

    it('every transition and recovery wrote a history row; updating a recovery row is refused by the trigger', async () => {
      expect(await historyOf(await appOf(arnelId))).toEqual([
        { action: 'WRITE_OFF_RECOMMENDED', from: null, to: 'RECOMMENDED' },
        { action: 'WRITE_OFF_APPROVED', from: 'RECOMMENDED', to: 'WRITTEN_OFF' },
        { action: 'RECOVERY_RECORDED', from: 'WRITTEN_OFF', to: 'WRITTEN_OFF' },
        { action: 'RECOVERY_RECORDED', from: 'WRITTEN_OFF', to: 'WRITTEN_OFF' },
      ]);
      await expect(ctx.ds.query('UPDATE write_off_recovery SET amount_centavos = 1 WHERE write_off_request_id = $1', [arnelReqId])).rejects.toThrow();
      await expect(ctx.ds.query('DELETE FROM write_off_recovery WHERE write_off_request_id = $1', [arnelReqId])).rejects.toThrow();
    });
  });
});

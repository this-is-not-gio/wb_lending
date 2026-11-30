import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import {
  Application, BookingRequest, BusinessClock, COLLECTIONS_SEED, CoreBankingSimulator, InstallmentRow, LoanAccount, seedCollections,
  seedEdwinContacts, seedTeresaRestructureRequest,
} from '@wb-lending/base';
import { createTestApp, resetCases, SEED, TestCtx, tokenFor } from './helpers';

/** LND-CLX-005, SS-007, WF-005: restructuring (openspec change restructuring). */
describe('loan restructuring', () => {
  let ctx: TestCtx;
  let jun: string;
  let leo: string; // simulator switches are tenant-admin only (integrations-console)
  let rina: string;
  let paolo: string;
  const TODAY = '2026-11-29';
  /** Manila wall-clock time on a Manila date, as a UTC instant (Manila is UTC+8). */
  const manila = (date: string, hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return new Date(Date.parse(`${date}T00:00:00Z`) + (h * 60 + m - 8 * 60) * 60_000).toISOString();
  };
  const setClock = (iso: string | null) => ctx.app.get(BusinessClock).set(iso);
  const core = () => ctx.app.get(CoreBankingSimulator);
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  let teresaId: string;
  let edwinId: string;
  let seq = 0;

  /**
   * A fresh loan cloned from Edwin's (booked, 12 DPD on TODAY, 12 installments with 1 paid) with its own account number,
   * so a test does not depend on the seed or on other tests. `bigPrincipalPesos` makes the first unpaid installment
   * that large, to push the outstanding principal above an approver's limit.
   */
  async function cloneLoan(opts: { bigPrincipalPesos?: number } = {}): Promise<{ id: string; applicationId: string }> {
    const ds: DataSource = ctx.ds;
    const loan = await ds.getRepository(LoanAccount).findOneByOrFail({ id: edwinId });
    const app = await ds.getRepository(Application).findOneByOrFail({ id: loan.applicationId });
    const br = await ds.getRepository(BookingRequest).findOneByOrFail({ id: loan.bookingRequestId });
    const installments = (await ds.getRepository(InstallmentRow).find({ where: { loanAccountId: edwinId } })).sort((a, b) => a.number - b.number);
    const { id: _a, ...appRest } = app;
    const newApp = await ds.getRepository(Application).save(ds.getRepository(Application).create({ ...appRest, id: randomUUID() }));
    const { id: _b, ...brRest } = br;
    const newBr = await ds.getRepository(BookingRequest).save(ds.getRepository(BookingRequest).create({ ...brRest, id: randomUUID(), applicationId: newApp.id }));
    const { id: _l, ...loanRest } = loan;
    const newLoan = await ds.getRepository(LoanAccount).save(ds.getRepository(LoanAccount).create({
      ...loanRest, id: randomUUID(), applicationId: newApp.id, bookingRequestId: newBr.id, accountNumber: `LN-97${String(++seq).padStart(3, '0')}`,
    }));
    const firstUnpaid = installments.find((i) => i.paidCentavos < i.totalCentavos)!;
    await ds.getRepository(InstallmentRow).insert(installments.map((i) => {
      const big = opts.bigPrincipalPesos && i.number === firstUnpaid.number ? opts.bigPrincipalPesos * 100 : null;
      return {
        loanAccountId: newLoan.id, number: i.number, dueDate: i.dueDate, principalCentavos: big ?? i.principalCentavos,
        interestCentavos: big ? 0 : i.interestCentavos, totalCentavos: big ?? i.totalCentavos, paidCentavos: i.paidCentavos,
      };
    }));
    return { id: newLoan.id, applicationId: newApp.id };
  }

  beforeAll(async () => {
    ctx = await createTestApp();
    await seedCollections(ctx.ds, TODAY, SEED.staff.marco);
    await seedEdwinContacts(ctx.ds, TODAY, SEED.staff.jun);
    await seedTeresaRestructureRequest(ctx.ds, SEED.staff.jun);
    jun = await tokenFor(ctx, SEED.staff.jun);
    leo = await tokenFor(ctx, SEED.staff.leo);
    rina = await tokenFor(ctx, SEED.staff.rina);
    paolo = await tokenFor(ctx, SEED.staff.paolo);
    teresaId = (await ctx.ds.getRepository(LoanAccount).findOneByOrFail({ accountNumber: 'LN-90001' })).id;
    edwinId = (await ctx.ds.getRepository(LoanAccount).findOneByOrFail({ accountNumber: 'LN-90002' })).id;
  });
  beforeEach(() => setClock(manila(TODAY, '10:00')));
  afterEach(async () => {
    setClock(null);
    await ctx.http().put('/simulators/core-banking').set(auth(leo)).send({ mode: 'NORMAL' }).expect(200);
  });
  afterAll(async () => {
    setClock(null);
    await resetCases(ctx.ds);
    await ctx.ds.query('DELETE FROM applicant WHERE id = ANY($1)', [Object.values(COLLECTIONS_SEED.applicant)]);
    await ctx.app.close();
  });

  // --- helpers -------------------------------------------------------------------------------------------------
  const view = async (id: string) => (await ctx.http().get(`/collections/accounts/${id}`).set(auth(jun)).expect(200)).body;
  const getRequest = async (id: string, token = rina) => (await ctx.http().get(`/collections/restructures/${id}`).set(auth(token)).expect(200)).body;
  const borrower = (loanAccountId: string, reason = 'Cannot keep up with the schedule', token = paolo) =>
    ctx.http().post('/simulators/borrower/restructure-requests').set(auth(token)).send({ loanAccountId, reason });
  const createReq = (loanId: string, body: unknown = { reason: 'Collector initiated', tenorMonths: 12, holiday: false }, token = jun) =>
    ctx.http().post(`/collections/accounts/${loanId}/restructures`).set(auth(token)).send(body as object);
  const propose = (id: string, body: unknown = { tenorMonths: 12, holiday: false }, token = jun) =>
    ctx.http().post(`/collections/restructures/${id}/propose`).set(auth(token)).send(body as object);
  const approve = (id: string, key: string | null, token = rina) => {
    const r = ctx.http().post(`/collections/restructures/${id}/approve`).set(auth(token));
    return key ? r.set('Idempotency-Key', key).send({}) : r.send({});
  };
  const book = (id: string, key: string | null, token = rina) => {
    const r = ctx.http().post(`/collections/restructures/${id}/book`).set(auth(token));
    return key ? r.set('Idempotency-Key', key).send({}) : r.send({});
  };
  const reject = (id: string, body: unknown, token = rina) =>
    ctx.http().post(`/collections/restructures/${id}/reject`).set(auth(token)).send(body as object);
  const setCore = (mode: string) => ctx.http().put('/simulators/core-banking').set(auth(leo)).send({ mode }).expect(200);
  const status = async (id: string) => (await getRequest(id)).status;
  /** A fresh delinquent loan with a PROPOSED collector request by Jun. */
  const proposedLoan = async (opts: { bigPrincipalPesos?: number } = {}) => {
    const loan = await cloneLoan(opts);
    const req = (await createReq(loan.id).expect(201)).body;
    return { loan, req };
  };
  const liveCount = async (loanId: string) =>
    Number((await ctx.ds.query('SELECT count(*)::int AS n FROM installment WHERE loan_account_id = $1 AND superseded_by IS NULL', [loanId]))[0].n);
  const supersededCount = async (loanId: string) =>
    Number((await ctx.ds.query('SELECT count(*)::int AS n FROM installment WHERE loan_account_id = $1 AND superseded_by IS NOT NULL', [loanId]))[0].n);
  const historyOf = async (applicationId: string): Promise<{ action: string; from: string | null; to: string }[]> =>
    (await ctx.ds.query(
      `SELECT action, from_status AS "from", to_status AS "to" FROM activity_history
        WHERE application_id = $1 AND (action LIKE 'RESTRUCTURE_%' OR action = 'BORROWER_REQUEST_SIMULATED') ORDER BY id`, [applicationId],
    ));

  // --- the borrower app simulator ------------------------------------------------------------------------------
  describe('Borrower restructure request (simulated)', () => {
    it('Borrower request arrives: 201 REQUESTED from the BORROWER source, with a history row; any signed-in staff may call it', async () => {
      const res = await borrower(edwinId).expect(201);
      expect(res.body).toMatchObject({ status: 'REQUESTED', source: 'BORROWER', loanAccountId: edwinId, accountNumber: 'LN-90002', reason: 'Cannot keep up with the schedule' });
      expect(res.body.preview).toBeNull();
      const app = (await ctx.ds.getRepository(LoanAccount).findOneByOrFail({ id: edwinId })).applicationId;
      expect(await historyOf(app)).toEqual([{ action: 'BORROWER_REQUEST_SIMULATED', from: null, to: 'REQUESTED' }]);
      await ctx.http().post('/simulators/borrower/restructure-requests').send({ loanAccountId: edwinId, reason: 'x' }).expect(401);
    });

    it('refuses a missing reason, a malformed loan id and an unknown loan', async () => {
      await borrower(edwinId, '').expect(400);
      await ctx.http().post('/simulators/borrower/restructure-requests').set(auth(paolo)).send({ loanAccountId: 'nope', reason: 'x' }).expect(400);
      await borrower(randomUUID()).expect(404);
    });
  });

  // --- proposing ------------------------------------------------------------------------------------------------
  describe('Collector proposes terms', () => {
    it('a collector request is created directly as PROPOSED with its proposer, outstanding principal and preview', async () => {
      const loan = await cloneLoan();
      const outstanding = (await view(loan.id)).outstandingPrincipalCentavos;
      const res = await createReq(loan.id, { reason: 'Collector initiated', tenorMonths: 6, holiday: true }).expect(201);
      expect(res.body).toMatchObject({ status: 'PROPOSED', source: 'COLLECTOR', tenorMonths: 6, holiday: true, proposedByName: 'Jun Ramos', outstandingPrincipalCentavos: outstanding });
      expect(res.body.preview).toHaveLength(6);
      expect(res.body.preview[0].dueDate).toBe('2027-01-29'); // TODAY + 2 months with the holiday
      expect(res.body.preview.reduce((s: number, i: { totalCentavos: number }) => s + i.totalCentavos, 0)).toBe(outstanding);
      expect(await historyOf(loan.applicationId)).toEqual([{ action: 'RESTRUCTURE_PROPOSED', from: null, to: 'PROPOSED' }]);
    });

    it('Proposing twice refused: 409 invalid-transition', async () => {
      const { req } = await proposedLoan();
      const res = await propose(req.id).expect(409);
      expect(res.body.type).toBe('/problems/invalid-transition');
    });

    it('Invalid tenor refused: 0, 37 and 6.5 give 400 and the request is unchanged', async () => {
      const loan = await cloneLoan();
      const req = (await borrower(loan.id).expect(201)).body;
      for (const tenorMonths of [0, 37, 6.5]) await propose(req.id, { tenorMonths, holiday: false }).expect(400);
      await propose(req.id, { tenorMonths: 12, holiday: 'no' }).expect(400);
      await propose(req.id, { tenorMonths: 12 }).expect(400);
      await createReq(loan.id, { reason: 'x', tenorMonths: 0, holiday: false }).expect(400);
      expect(await getRequest(req.id)).toMatchObject({ status: 'REQUESTED', tenorMonths: null, preview: null });
    });

    it('Other roles cannot propose: an approver or a loan officer gets 403', async () => {
      const loan = await cloneLoan();
      const req = (await borrower(loan.id).expect(201)).body;
      await propose(req.id, { tenorMonths: 12, holiday: false }, rina).expect(403);
      await propose(req.id, { tenorMonths: 12, holiday: false }, paolo).expect(403);
      await createReq(loan.id, undefined, rina).expect(403);
      expect(await status(req.id)).toBe('REQUESTED');
    });

    it('proposing on a REQUESTED request moves it to PROPOSED with a history row', async () => {
      const loan = await cloneLoan();
      const req = (await borrower(loan.id).expect(201)).body;
      const res = await propose(req.id, { tenorMonths: 3, holiday: false }).expect(201);
      expect(res.body).toMatchObject({ status: 'PROPOSED', proposedByName: 'Jun Ramos', tenorMonths: 3 });
      expect((await historyOf(loan.applicationId)).map((h) => `${h.from}>${h.to}`)).toEqual(['null>REQUESTED', 'REQUESTED>PROPOSED']);
    });
  });

  describe('One active request per delinquent loan', () => {
    it('Second active request refused: 422 restructure-open, for REQUESTED, PROPOSED and APPROVED alike', async () => {
      const loan = await cloneLoan();
      await borrower(loan.id).expect(201);
      expect((await createReq(loan.id).expect(422)).body.type).toBe('/problems/restructure-open');
      expect((await borrower(loan.id).expect(422)).body.type).toBe('/problems/restructure-open');
      const { loan: l2, req } = await proposedLoan();
      expect((await createReq(l2.id).expect(422)).body.type).toBe('/problems/restructure-open');
      await setCore('OUTAGE');
      await approve(req.id, randomUUID()).expect(503);
      expect(await status(req.id)).toBe('APPROVED');
      expect((await createReq(l2.id).expect(422)).body.type).toBe('/problems/restructure-open');
    });

    it('Current loan refused: 422 not-delinquent', async () => {
      const loan = await cloneLoan();
      await ctx.ds.query('UPDATE installment SET paid_centavos = total_centavos WHERE loan_account_id = $1', [loan.id]);
      expect((await createReq(loan.id).expect(422)).body.type).toBe('/problems/not-delinquent');
      expect((await borrower(loan.id).expect(422)).body.type).toBe('/problems/not-delinquent');
    });

    it('the database index also stops two active requests on one loan', async () => {
      const loan = await cloneLoan();
      await ctx.ds.query(`INSERT INTO restructure_request (loan_account_id, source, reason, status) VALUES ($1, 'BORROWER', 'a', 'REQUESTED')`, [loan.id]);
      await expect(
        ctx.ds.query(`INSERT INTO restructure_request (loan_account_id, source, reason, status) VALUES ($1, 'BORROWER', 'b', 'PROPOSED')`, [loan.id]),
      ).rejects.toThrow(/restructure_request_one_active_idx/);
    });
  });

  // --- approval ---------------------------------------------------------------------------------------------------
  describe('Approval by someone else within authority', () => {
    it('Proposer cannot approve: 403 same-maker-checker and the request stays PROPOSED', async () => {
      const { req } = await proposedLoan();
      const res = await approve(req.id, randomUUID(), jun).expect(403);
      expect(res.body.type).toBe('/problems/same-maker-checker');
      expect(await status(req.id)).toBe('PROPOSED');
    });

    it('maker-checker is checked before the status: the proposer approving a REJECTED request still sees same-maker-checker', async () => {
      const { req } = await proposedLoan();
      await reject(req.id, { reason: 'No' }).expect(201);
      expect((await approve(req.id, randomUUID(), jun).expect(403)).body.type).toBe('/problems/same-maker-checker');
    });

    it('Other non-approvers refused: a loan officer gets 403; a collector who is not the proposer gets 403 not-approver', async () => {
      const { loan, req } = await proposedLoan();
      await approve(req.id, randomUUID(), paolo).expect(403);
      // A request proposed by someone else, approved by Jun: refused by the service, not only by the route.
      const other = await cloneLoan();
      const row: { id: string }[] = await ctx.ds.query(
        `INSERT INTO restructure_request (loan_account_id, source, reason, status, tenor_months, holiday, outstanding_principal_centavos, preview, proposed_by, proposed_at)
         VALUES ($1, 'COLLECTOR', 'r', 'PROPOSED', 12, false, 100, '[]', $2, now()) RETURNING id`, [other.id, SEED.staff.ella],
      );
      expect((await approve(row[0].id, randomUUID(), jun).expect(403)).body.type).toBe('/problems/not-approver');
      expect(await status(req.id)).toBe('PROPOSED');
      expect(await status(row[0].id)).toBe('PROPOSED');
      expect(await liveCount(loan.id)).toBe(12);
    });

    it('Above the committee threshold blocked: 403 authority-breach, ABOVE_COMMITTEE_THRESHOLD with the committee hint, and the request stays PROPOSED', async () => {
      const { loan, req } = await proposedLoan({ bigPrincipalPesos: 1_500_000 });
      const res = await approve(req.id, randomUUID()).expect(403);
      expect(res.body).toMatchObject({ type: '/problems/authority-breach', reason: 'ABOVE_COMMITTEE_THRESHOLD', hint: 'Route to credit committee.' });
      expect(await status(req.id)).toBe('PROPOSED');
      expect(await supersededCount(loan.id)).toBe(0);
    });

    it('Missing idempotency key: 400 and the request stays PROPOSED', async () => {
      const { req } = await proposedLoan();
      await approve(req.id, null).expect(400);
      await book(req.id, null).expect(400);
      expect(await status(req.id)).toBe('PROPOSED');
    });

    it('approving a REQUESTED request is refused with 409 invalid-transition', async () => {
      const loan = await cloneLoan();
      const req = (await borrower(loan.id).expect(201)).body;
      expect((await approve(req.id, randomUUID()).expect(409)).body.type).toBe('/problems/invalid-transition');
    });

    it('drift is refused: 409 restructure-stale while the request is still PROPOSED, so it can be rejected and proposed again', async () => {
      const { loan, req } = await proposedLoan();
      // The last installment is paid early: the outstanding principal changes but the loan stays delinquent.
      const last = (await ctx.ds.getRepository(InstallmentRow).find({ where: { loanAccountId: loan.id } })).sort((a, b) => b.number - a.number)[0];
      await ctx.ds.getRepository(InstallmentRow).update({ id: last.id }, { paidCentavos: last.totalCentavos });
      expect((await approve(req.id, randomUUID()).expect(409)).body.type).toBe('/problems/restructure-stale');
      expect(await status(req.id)).toBe('PROPOSED');
      await reject(req.id, { reason: 'Balance changed' }).expect(201);
      await createReq(loan.id).expect(201);
    });
  });

  describe('Booking the restructure', () => {
    it('books once: approving returns BOOKED, the loan is current with the new schedule, and old unpaid installments are superseded', async () => {
      const { loan, req } = await proposedLoan();
      const before = await view(loan.id);
      const res = await approve(req.id, randomUUID()).expect(200);
      expect(res.body).toMatchObject({ status: 'BOOKED', approvedByName: 'Rina Aquino', proposedByName: 'Jun Ramos' });
      const after = await view(loan.id);
      expect(after.dpd).toBe(0);
      expect(after.bucket).toBeNull();
      expect(after.overdueCentavos).toBe(0);
      const fresh = after.installments.filter((i: { paidCentavos: number; totalCentavos: number }) => i.paidCentavos < i.totalCentavos);
      expect(fresh).toHaveLength(12);
      expect(fresh.reduce((s: number, i: { totalCentavos: number }) => s + i.totalCentavos, 0)).toBe(before.outstandingPrincipalCentavos);
      expect(after.outstandingPrincipalCentavos).toBe(before.outstandingPrincipalCentavos);
      // Old unpaid installments are kept for history, marked superseded; their numbers are not reused.
      expect(await supersededCount(loan.id)).toBe(11);
      expect(Math.min(...fresh.map((i: { number: number }) => i.number))).toBe(13);
      expect(after.restructure).toMatchObject({ id: req.id, status: 'BOOKED' });
      expect((await historyOf(loan.applicationId)).map((h) => `${h.from}>${h.to}`)).toEqual(['null>PROPOSED', 'PROPOSED>APPROVED', 'APPROVED>BOOKED']);
    });

    it('a booked loan leaves the queue and the summary, and cannot be contacted or promised on (superseded installments do not count)', async () => {
      const { loan, req } = await proposedLoan();
      const queueBefore = (await ctx.http().get('/collections/queue').set(auth(jun)).expect(200)).body;
      const summaryBefore = (await ctx.http().get('/collections/summary').set(auth(jun)).expect(200)).body;
      expect(queueBefore.some((r: { loanAccountId: string }) => r.loanAccountId === loan.id)).toBe(true);
      await approve(req.id, randomUUID()).expect(200);
      const queueAfter = (await ctx.http().get('/collections/queue').set(auth(jun)).expect(200)).body;
      const summaryAfter = (await ctx.http().get('/collections/summary').set(auth(jun)).expect(200)).body;
      expect(queueAfter.some((r: { loanAccountId: string }) => r.loanAccountId === loan.id)).toBe(false);
      expect(summaryAfter.totalCount).toBe(summaryBefore.totalCount - 1);
      expect(summaryAfter.totalOverdueCentavos).toBeLessThan(summaryBefore.totalOverdueCentavos);
      const contact = await ctx.http().post(`/collections/accounts/${loan.id}/contacts`).set(auth(jun)).send({ channel: 'CALL', outcome: 'SPOKE' }).expect(422);
      expect(contact.body.type).toBe('/problems/not-delinquent');
      const promise = await ctx.http().post(`/collections/accounts/${loan.id}/promises`).set(auth(jun)).send({ amountCentavos: 100, payBy: TODAY }).expect(422);
      expect(promise.body.type).toBe('/problems/not-delinquent');
    });

    it('Approving twice refused: a BOOKED request approved with a new key gives 409 invalid-transition', async () => {
      const { req } = await proposedLoan();
      await approve(req.id, randomUUID()).expect(200);
      expect((await approve(req.id, randomUUID()).expect(409)).body.type).toBe('/problems/invalid-transition');
    });

    it('Repeat key returns the original: the same key replays the identical response and core records one restructure', async () => {
      const { loan, req } = await proposedLoan();
      const key = randomUUID();
      const before = core().restructureCount;
      const first = await approve(req.id, key).expect(200);
      const again = await approve(req.id, key).expect(200);
      expect(again.body).toEqual(first.body);
      expect(core().restructureCount).toBe(before + 1);
      expect(await liveCount(loan.id)).toBe(1 + 12);
    });

    it('two simultaneous approvals book once: one 200 and one 409', async () => {
      const { loan, req } = await proposedLoan();
      const before = core().restructureCount;
      const results = await Promise.all([approve(req.id, randomUUID()), approve(req.id, randomUUID())]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(core().restructureCount).toBe(before + 1);
      expect(await liveCount(loan.id)).toBe(1 + 12);
    });
  });

  describe('Core outage during booking', () => {
    it('Outage then retry: 503, the request is APPROVED and the schedule unchanged; a new key after recovery books exactly once', async () => {
      const { loan, req } = await proposedLoan();
      const before = core().restructureCount;
      await setCore('OUTAGE');
      const failed = await approve(req.id, 'key-outage').expect(503);
      expect(failed.body).toMatchObject({ type: '/problems/core-unavailable', hint: 'Retry the booking.' });
      expect(await status(req.id)).toBe('APPROVED');
      expect(await supersededCount(loan.id)).toBe(0);
      expect(await liveCount(loan.id)).toBe(12);
      expect(core().restructureCount).toBe(before);
      await setCore('NORMAL');
      // The stored 503 is replayed for the same key, so a retry must use a new one.
      expect((await approve(req.id, 'key-outage')).status).toBe(503);
      const booked = await book(req.id, 'key-retry').expect(200);
      expect(booked.body.status).toBe('BOOKED');
      expect(core().restructureCount).toBe(before + 1);
      expect(await liveCount(loan.id)).toBe(1 + 12);
      expect(await supersededCount(loan.id)).toBe(11);
      expect((await historyOf(loan.applicationId)).map((h) => `${h.from}>${h.to}`)).toEqual(['null>PROPOSED', 'PROPOSED>APPROVED', 'APPROVED>BOOKED']);
    });

    it('a core TIMEOUT is also a retryable 503 that leaves the request APPROVED', async () => {
      const prev = process.env.CORE_TIMEOUT_MS;
      process.env.CORE_TIMEOUT_MS = '300';
      try {
        const { req } = await proposedLoan();
        await setCore('TIMEOUT');
        expect((await approve(req.id, randomUUID()).expect(503)).body.type).toBe('/problems/core-unavailable');
        expect(await status(req.id)).toBe('APPROVED');
      } finally {
        if (prev === undefined) delete process.env.CORE_TIMEOUT_MS;
        else process.env.CORE_TIMEOUT_MS = prev;
      }
    });

    it('book on a PROPOSED or BOOKED request gives 409 invalid-transition; a loan officer or collector gets 403', async () => {
      const { req } = await proposedLoan();
      expect((await book(req.id, randomUUID()).expect(409)).body.type).toBe('/problems/invalid-transition');
      await book(req.id, randomUUID(), jun).expect(403);
      await book(req.id, randomUUID(), paolo).expect(403);
      await approve(req.id, randomUUID()).expect(200);
      expect((await book(req.id, randomUUID()).expect(409)).body.type).toBe('/problems/invalid-transition');
    });
  });

  describe('Reject a request', () => {
    it('Rejected then re-requested: REJECTED with the reason and a history row, and a new collector request is allowed', async () => {
      const { loan, req } = await proposedLoan();
      const res = await reject(req.id, { reason: 'Income not verified' }).expect(201);
      expect(res.body).toMatchObject({ status: 'REJECTED', rejectedReason: 'Income not verified', rejectedByName: 'Rina Aquino' });
      await createReq(loan.id).expect(201);
      expect((await historyOf(loan.applicationId)).map((h) => `${h.from}>${h.to}`)).toEqual(['null>PROPOSED', 'PROPOSED>REJECTED', 'null>PROPOSED']);
    });

    it('a REQUESTED request can be rejected too', async () => {
      const loan = await cloneLoan();
      const req = (await borrower(loan.id).expect(201)).body;
      expect((await reject(req.id, { reason: 'Duplicate' }).expect(201)).body.status).toBe('REJECTED');
    });

    it('an empty or missing reason gives 400 and the request is unchanged; other roles get 403', async () => {
      const { req } = await proposedLoan();
      await reject(req.id, { reason: '   ' }).expect(400);
      await reject(req.id, {}).expect(400);
      await reject(req.id, { reason: 'No' }, jun).expect(403);
      await reject(req.id, { reason: 'No' }, paolo).expect(403);
      expect(await status(req.id)).toBe('PROPOSED');
    });

    it('rejecting a BOOKED or an APPROVED request gives 409 invalid-transition', async () => {
      const { req } = await proposedLoan();
      await approve(req.id, randomUUID()).expect(200);
      expect((await reject(req.id, { reason: 'Too late' }).expect(409)).body.type).toBe('/problems/invalid-transition');
      const { req: req2 } = await proposedLoan();
      await setCore('OUTAGE');
      await approve(req2.id, randomUUID()).expect(503);
      expect((await reject(req2.id, { reason: 'Too late' }).expect(409)).body.type).toBe('/problems/invalid-transition');
    });
  });

  describe('Restructure reads', () => {
    it('a loan officer gets 403 on both reads; unknown and malformed ids are 404; a bad status filter is 400', async () => {
      await ctx.http().get('/collections/restructures').set(auth(paolo)).expect(403);
      const { req } = await proposedLoan();
      await ctx.http().get(`/collections/restructures/${req.id}`).set(auth(paolo)).expect(403);
      await ctx.http().get(`/collections/restructures/${randomUUID()}`).set(auth(rina)).expect(404);
      await ctx.http().get('/collections/restructures/not-a-uuid').set(auth(rina)).expect(404);
      await ctx.http().get('/collections/restructures?status=WHATEVER').set(auth(rina)).expect(400);
    });

    it('both the approver and the collector can list and read, with the status filter applied', async () => {
      const { req } = await proposedLoan();
      for (const token of [rina, jun]) {
        const list = (await ctx.http().get('/collections/restructures?status=PROPOSED').set(auth(token)).expect(200)).body;
        const row = list.find((r: { id: string }) => r.id === req.id);
        expect(row).toMatchObject({ status: 'PROPOSED', proposedByName: 'Jun Ramos', source: 'COLLECTOR' });
        expect(list.every((r: { status: string }) => r.status === 'PROPOSED')).toBe(true);
        expect((await getRequest(req.id, token)).id).toBe(req.id);
      }
    });

    it('the loan view carries its latest request, or null', async () => {
      const loan = await cloneLoan();
      expect((await view(loan.id)).restructure).toBeNull();
      const first = (await createReq(loan.id).expect(201)).body;
      await reject(first.id, { reason: 'No' }).expect(201);
      const second = (await createReq(loan.id, { reason: 'Again', tenorMonths: 24, holiday: false }).expect(201)).body;
      expect((await view(loan.id)).restructure).toMatchObject({ id: second.id, status: 'PROPOSED', tenorMonths: 24 });
    });
  });

  // --- Teresa's journey: uses the seeded request, so it runs last and in order ---------------------------------------
  describe("Teresa Villanueva's restructure (F7 step 3)", () => {
    let requestId: string;
    let outstanding: number;
    let queueCount: number;

    it('her seeded borrower request is REQUESTED, and a second collector request is refused', async () => {
      const v = await view(teresaId);
      expect(v.restructure).toMatchObject({ status: 'REQUESTED', source: 'BORROWER', reason: 'Reduced working hours; requests longer term' });
      requestId = v.restructure.id;
      outstanding = v.outstandingPrincipalCentavos;
      queueCount = (await ctx.http().get('/collections/summary').set(auth(jun)).expect(200)).body.totalCount;
      expect((await createReq(teresaId).expect(422)).body.type).toBe('/problems/restructure-open');
    });

    it("Teresa's request proposed: Jun proposes 12 months with no holiday; the preview has 12 installments totalling the outstanding principal", async () => {
      const res = await propose(requestId, { tenorMonths: 12, holiday: false }).expect(201);
      expect(res.body).toMatchObject({ status: 'PROPOSED', proposedByName: 'Jun Ramos', tenorMonths: 12, outstandingPrincipalCentavos: outstanding });
      expect(res.body.preview).toHaveLength(12);
      expect(res.body.preview.reduce((s: number, i: { totalCentavos: number }) => s + i.totalCentavos, 0)).toBe(outstanding);
      expect(res.body.preview[0].dueDate).toBe('2026-12-29');
    });

    it('Approver sees proposed requests: Rina lists PROPOSED and finds Teresa with her preview and Jun as proposer', async () => {
      const list = (await ctx.http().get('/collections/restructures?status=PROPOSED').set(auth(rina)).expect(200)).body;
      const row = list.find((r: { id: string }) => r.id === requestId);
      expect(row).toMatchObject({ borrowerName: 'Teresa Villanueva', accountNumber: 'LN-90001', proposedByName: 'Jun Ramos' });
      expect(row.preview).toHaveLength(12);
    });

    it("Jun's own approval is refused with same-maker-checker, and the request stays PROPOSED", async () => {
      expect((await approve(requestId, randomUUID(), jun).expect(403)).body.type).toBe('/problems/same-maker-checker');
      expect(await status(requestId)).toBe('PROPOSED');
    });

    it('Teresa restructured: Rina approves, the request is BOOKED, Teresa is at DPD 0 with 12 new installments and has left the queue', async () => {
      const res = await approve(requestId, randomUUID()).expect(200);
      expect(res.body.status).toBe('BOOKED');
      const v = await view(teresaId);
      expect(v.dpd).toBe(0);
      const fresh = v.installments.filter((i: { paidCentavos: number; totalCentavos: number }) => i.paidCentavos < i.totalCentavos);
      expect(fresh).toHaveLength(12);
      expect(fresh.reduce((s: number, i: { totalCentavos: number }) => s + i.totalCentavos, 0)).toBe(outstanding);
      const queue = (await ctx.http().get('/collections/queue').set(auth(jun)).expect(200)).body;
      expect(queue.some((r: { accountNumber: string }) => r.accountNumber === 'LN-90001')).toBe(false);
      expect((await ctx.http().get('/collections/summary').set(auth(jun)).expect(200)).body.totalCount).toBe(queueCount - 1);
      const app = (await ctx.ds.getRepository(LoanAccount).findOneByOrFail({ id: teresaId })).applicationId;
      expect((await historyOf(app)).map((h) => `${h.from}>${h.to}`)).toEqual(['null>REQUESTED', 'REQUESTED>PROPOSED', 'PROPOSED>APPROVED', 'APPROVED>BOOKED']);
    });
  });
});

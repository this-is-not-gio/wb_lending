import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import {
  Application, BookingRequest, BusinessClock, COLLECTIONS_SEED, InstallmentRow, LoanAccount, seedCollections, seedEdwinContacts,
} from '@wb-lending/base';
import { createTestApp, resetCases, SEED, TestCtx, tokenFor } from './helpers';

/** LND-CLX-004/007, CMP-009: loan collection view, contact logging and contact rules (openspec change collection-contacts). */
describe('collection contacts', () => {
  let ctx: TestCtx;
  let jun: string;
  const TODAY = '2026-11-29';
  const plusDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  /** Manila wall-clock time on a Manila date, as a UTC instant (Manila is UTC+8). */
  const manila = (date: string, hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return new Date(Date.parse(`${date}T00:00:00Z`) + (h * 60 + m - 8 * 60) * 60_000).toISOString();
  };
  const setClock = (iso: string | null) => ctx.app.get(BusinessClock).set(iso);

  let teresaId: string;
  let edwinId: string;
  let seq = 0;

  /**
   * A fresh loan cloned from Teresa's (booked, 34 DPD on TODAY) with its own account number and no activity, so a test
   * does not depend on the seed or on other tests. `current` makes every installment paid, so nothing is due.
   */
  async function cloneLoan(opts: { current?: boolean } = {}): Promise<string> {
    const ds: DataSource = ctx.ds;
    const loan = await ds.getRepository(LoanAccount).findOneByOrFail({ id: teresaId });
    const app = await ds.getRepository(Application).findOneByOrFail({ id: loan.applicationId });
    const br = await ds.getRepository(BookingRequest).findOneByOrFail({ id: loan.bookingRequestId });
    const installments = await ds.getRepository(InstallmentRow).find({ where: { loanAccountId: teresaId } });
    const { id: _a, ...appRest } = app;
    const newApp = await ds.getRepository(Application).save(ds.getRepository(Application).create({ ...appRest, id: randomUUID() }));
    const { id: _b, ...brRest } = br;
    const newBr = await ds.getRepository(BookingRequest).save(
      ds.getRepository(BookingRequest).create({ ...brRest, id: randomUUID(), applicationId: newApp.id }),
    );
    const { id: _l, ...loanRest } = loan;
    const newLoan = await ds.getRepository(LoanAccount).save(ds.getRepository(LoanAccount).create({
      ...loanRest, id: randomUUID(), applicationId: newApp.id, bookingRequestId: newBr.id, accountNumber: `LN-95${String(++seq).padStart(3, '0')}`,
    }));
    await ds.getRepository(InstallmentRow).insert(installments.map((i) => ({
      loanAccountId: newLoan.id, number: i.number, dueDate: i.dueDate, principalCentavos: i.principalCentavos,
      interestCentavos: i.interestCentavos, totalCentavos: i.totalCentavos,
      paidCentavos: opts.current ? i.totalCentavos : i.paidCentavos,
    })));
    return newLoan.id;
  }

  beforeAll(async () => {
    ctx = await createTestApp();
    await seedCollections(ctx.ds, TODAY, SEED.staff.marco);
    await seedEdwinContacts(ctx.ds, TODAY, SEED.staff.jun);
    jun = await tokenFor(ctx, SEED.staff.jun);
    teresaId = (await ctx.ds.getRepository(LoanAccount).findOneByOrFail({ accountNumber: 'LN-90001' })).id;
    edwinId = (await ctx.ds.getRepository(LoanAccount).findOneByOrFail({ accountNumber: 'LN-90002' })).id;
  });
  beforeEach(() => setClock(manila(TODAY, '10:00')));
  afterEach(() => setClock(null));
  afterAll(async () => {
    setClock(null);
    await resetCases(ctx.ds);
    await ctx.ds.query('DELETE FROM applicant WHERE id = ANY($1)', [Object.values(COLLECTIONS_SEED.applicant)]);
    await ctx.app.close();
  });

  const get = (id: string, token = jun) => ctx.http().get(`/collections/accounts/${id}`).set('Authorization', `Bearer ${token}`);
  const post = (id: string, body: unknown, token = jun) =>
    ctx.http().post(`/collections/accounts/${id}/contacts`).set('Authorization', `Bearer ${token}`).send(body as object);
  const activityCount = async (id: string) =>
    Number((await ctx.ds.query('SELECT count(*)::int AS n FROM collection_activity WHERE loan_account_id = $1', [id]))[0].n);
  const call = { channel: 'CALL', outcome: 'SPOKE', note: 'Will pay Friday' };

  describe('GET /collections/accounts/:id', () => {
    it("shows Teresa at 34 DPD in 31-60 with installment 1 paid and the automated SMS in the history", async () => {
      const res = await get(teresaId).expect(200);
      expect(res.body).toMatchObject({
        accountNumber: 'LN-90001', borrowerName: 'Teresa Villanueva', dpd: 34, bucket: '31-60', nextAction: 'Call and request promise to pay',
      });
      expect(Number.isInteger(res.body.overdueCentavos) && res.body.overdueCentavos > 0).toBe(true);
      expect(res.body.installments[0]).toMatchObject({ number: 1 });
      expect(res.body.installments[0].paidCentavos).toBe(res.body.installments[0].totalCentavos);
      expect(res.body.installments[1].paidCentavos).toBe(0);
      expect(res.body.history).toEqual([
        expect.objectContaining({ channel: 'SMS', summary: 'SMS reminder sent', automated: true, actorName: null }),
      ]);
      expect(res.body.contactRules).toMatchObject({ allowedNow: true, blockedReason: null, contactsToday: 0, dailyLimit: 3 });
      expect(res.body.contactRules.window).toEqual({ start: '08:00', end: '20:00', timeZone: 'Asia/Manila' });
    });

    it('returns 404 with problem details for an unknown loan', async () => {
      const res = await get(randomUUID()).expect(404);
      expect(res.body).toMatchObject({ status: 404 });
      expect(res.body.title).toBeDefined();
    });

    it.each([['loan officer', SEED.staff.paolo], ['approver', SEED.staff.rina]])('refuses the %s with 403', async (_l, id) => {
      await get(teresaId, await tokenFor(ctx, id)).expect(403);
    });
  });

  describe('POST /collections/accounts/:id/contacts', () => {
    it('logs a call first in the history with Jun Ramos as actor', async () => {
      const loan = await cloneLoan();
      const res = await post(loan, call).expect(201);
      expect(res.body).toMatchObject({ channel: 'CALL', outcome: 'SPOKE', automated: false, actorName: 'Jun Ramos' });
      const view = (await get(loan).expect(200)).body;
      expect(view.history[0]).toMatchObject({
        channel: 'CALL', outcome: 'SPOKE', summary: 'Call · Spoke: Will pay Friday', automated: false, actorName: 'Jun Ramos',
        occurredAt: manila(TODAY, '10:00'),
      });
      expect(view.contactRules.contactsToday).toBe(1);
    });

    it.each([
      ['SMS with outcome SPOKE', { channel: 'SMS', outcome: 'SPOKE' }],
      ['channel VISIT', { channel: 'VISIT', outcome: 'SPOKE' }],
      ['a 501-character note', { channel: 'CALL', outcome: 'SPOKE', note: 'x'.repeat(501) }],
    ])('rejects %s with 400 and stores nothing', async (_l, body) => {
      const loan = await cloneLoan();
      const res = await post(loan, body).expect(400);
      expect(res.body).toMatchObject({ status: 400 });
      expect(await activityCount(loan)).toBe(0);
    });

    it('accepts a 500-character note', async () => {
      const loan = await cloneLoan();
      await post(loan, { ...call, note: 'x'.repeat(500) }).expect(201);
    });

    it('refuses a loan officer with 403 and stores nothing', async () => {
      const before = await activityCount(teresaId);
      await post(teresaId, call, await tokenFor(ctx, SEED.staff.paolo)).expect(403);
      expect(await activityCount(teresaId)).toBe(before);
    });

    it('returns 404 for an unknown loan', async () => {
      await post(randomUUID(), call).expect(404);
    });
  });

  describe('contact hours', () => {
    it.each([
      ['08:00', 201], ['19:59', 201], ['07:59', 422], ['20:00', 422],
    ])('at %s Manila the response is %i', async (time, status) => {
      const loan = await cloneLoan();
      setClock(manila(TODAY, time));
      const res = await post(loan, call).expect(status);
      if (status === 422) {
        expect(res.body.type).toContain('/problems/contact-hours');
        expect(await activityCount(loan)).toBe(0);
      }
    });

    it('reports CONTACT_HOURS in the view at 21:15', async () => {
      setClock(manila(TODAY, '21:15'));
      const res = await get(teresaId).expect(200);
      expect(res.body.contactRules).toMatchObject({ allowedNow: false, blockedReason: 'CONTACT_HOURS' });
    });
  });

  describe('daily contact limit', () => {
    it("refuses Edwin's 4th contact on the seed date and leaves the count unchanged", async () => {
      const before = await activityCount(edwinId);
      setClock(manila(TODAY, '15:00'));
      const view = (await get(edwinId).expect(200)).body;
      expect(view.contactRules).toMatchObject({ allowedNow: false, blockedReason: 'CONTACT_LIMIT', contactsToday: 3 });
      const res = await post(edwinId, call).expect(422);
      expect(res.body.type).toContain('/problems/contact-limit');
      expect(await activityCount(edwinId)).toBe(before);
    });

    it('allows a contact the next day at 09:00', async () => {
      const loan = await cloneLoan();
      for (let i = 0; i < 3; i++) await post(loan, call).expect(201);
      await post(loan, call).expect(422);
      setClock(manila(plusDays(TODAY, 1), '09:00'));
      await post(loan, call).expect(201);
    });

    it('counts automated reminders toward the limit', async () => {
      const loan = await cloneLoan();
      await ctx.ds.query(
        `INSERT INTO collection_activity (loan_account_id, channel, outcome, summary, automated, actor_id, occurred_at) VALUES
          ($1, 'SMS', 'SMS_SENT', 'SMS reminder sent', true, NULL, $2),
          ($1, 'CALL', 'NO_ANSWER', 'Call · No answer', false, $3, $4),
          ($1, 'CALL', 'NO_ANSWER', 'Call · No answer', false, $3, $5)`,
        [loan, manila(TODAY, '08:30'), SEED.staff.jun, manila(TODAY, '09:00'), manila(TODAY, '09:30')],
      );
      const res = await post(loan, call).expect(422);
      expect(res.body.type).toContain('/problems/contact-limit');
    });
  });

  describe('delinquency', () => {
    it('refuses a contact on a current loan and shows it as NOT_DELINQUENT', async () => {
      const loan = await cloneLoan({ current: true });
      const res = await post(loan, call).expect(422);
      expect(res.body.type).toContain('/problems/not-delinquent');
      expect(await activityCount(loan)).toBe(0);
      const view = (await get(loan).expect(200)).body;
      expect(view).toMatchObject({ dpd: 0, bucket: null, nextAction: null });
      expect(view.contactRules).toMatchObject({ allowedNow: false, blockedReason: 'NOT_DELINQUENT' });
    });
  });

  describe('append-only', () => {
    it('refuses a direct UPDATE or DELETE on collection_activity', async () => {
      await expect(ctx.ds.query(`UPDATE collection_activity SET summary = 'x' WHERE loan_account_id = $1`, [teresaId])).rejects.toThrow();
      await expect(ctx.ds.query('DELETE FROM collection_activity WHERE loan_account_id = $1', [teresaId])).rejects.toThrow();
    });
  });

  describe('C1 queue unchanged', () => {
    it("keeps Teresa's latest activity and summary", async () => {
      const res = await ctx.http().get('/collections/queue').set('Authorization', `Bearer ${jun}`).expect(200);
      const teresa = res.body.find((r: { borrowerName: string }) => r.borrowerName === 'Teresa Villanueva');
      expect(teresa.latestActivity).toMatchObject({ summary: 'SMS reminder sent', automated: true });
    });
  });
});

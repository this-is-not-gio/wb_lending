import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import {
  Application, BookingRequest, BusinessClock, COLLECTIONS_SEED, InstallmentRow, LoanAccount, seedCollections, seedEdwinContacts,
  seedLornaPromise,
} from '@wb-lending/base';
import { createTestApp, resetCases, SEED, TestCtx, tokenFor } from './helpers';

/** LND-CLX-004: promise to pay, derived status and escalation (openspec change promise-to-pay). */
describe('promise to pay', () => {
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
  let lornaId: string;
  let seq = 0;

  /**
   * A fresh loan cloned from Teresa's (booked, 34 DPD on TODAY) with its own account number, no activity and no
   * promise, so a test does not depend on the seed or on other tests. `current` makes every installment paid.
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
      ...loanRest, id: randomUUID(), applicationId: newApp.id, bookingRequestId: newBr.id, accountNumber: `LN-96${String(++seq).padStart(3, '0')}`,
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
    await seedLornaPromise(ctx.ds, TODAY, SEED.staff.jun);
    jun = await tokenFor(ctx, SEED.staff.jun);
    teresaId = (await ctx.ds.getRepository(LoanAccount).findOneByOrFail({ accountNumber: 'LN-90001' })).id;
    lornaId = (await ctx.ds.getRepository(LoanAccount).findOneByOrFail({ accountNumber: 'LN-90003' })).id;
  });
  beforeEach(() => setClock(manila(TODAY, '10:00')));
  afterEach(() => setClock(null));
  afterAll(async () => {
    setClock(null);
    await resetCases(ctx.ds);
    await ctx.ds.query('DELETE FROM applicant WHERE id = ANY($1)', [Object.values(COLLECTIONS_SEED.applicant)]);
    await ctx.app.close();
  });

  const view = async (id: string) => (await ctx.http().get(`/collections/accounts/${id}`).set('Authorization', `Bearer ${jun}`).expect(200)).body;
  const post = (id: string, body: unknown, token = jun) =>
    ctx.http().post(`/collections/accounts/${id}/promises`).set('Authorization', `Bearer ${token}`).send(body as object);
  const postContact = (id: string) =>
    ctx.http().post(`/collections/accounts/${id}/contacts`).set('Authorization', `Bearer ${jun}`).send({ channel: 'CALL', outcome: 'SPOKE' });
  const promiseCount = async (id: string) =>
    Number((await ctx.ds.query('SELECT count(*)::int AS n FROM promise_to_pay WHERE loan_account_id = $1', [id]))[0].n);
  const historyCount = async (loanId: string) =>
    Number((await ctx.ds.query(
      `SELECT count(*)::int AS n FROM activity_history h JOIN loan_account l ON l.application_id = h.application_id
       WHERE l.id = $1 AND h.action = 'PROMISE_RECORDED'`, [loanId],
    ))[0].n);
  /** A delinquent clone and its overdue amount. */
  const freshLoan = async () => {
    const id = await cloneLoan();
    return { id, overdue: (await view(id)).overdueCentavos as number };
  };

  describe('POST /collections/accounts/:id/promises', () => {
    it('records a promise: 201 OPEN, first in the view with Jun Ramos, one PROMISE_RECORDED history row', async () => {
      const { id, overdue } = await freshLoan();
      const res = await post(id, { amountCentavos: overdue, payBy: plusDays(TODAY, 7) }).expect(201);
      expect(res.body).toMatchObject({ amountCentavos: overdue, payBy: plusDays(TODAY, 7), status: 'OPEN', recordedByName: 'Jun Ramos' });
      const v = await view(id);
      expect(v.promises).toHaveLength(1);
      expect(v.promises[0]).toMatchObject({
        amountCentavos: overdue, payBy: plusDays(TODAY, 7), status: 'OPEN', recordedByName: 'Jun Ramos', recordedAt: manila(TODAY, '10:00'),
      });
      expect(await historyCount(id)).toBe(1);
      const [h] = await ctx.ds.query(
        `SELECT h.* FROM activity_history h JOIN loan_account l ON l.application_id = h.application_id WHERE l.id = $1 AND h.action = 'PROMISE_RECORDED'`, [id],
      );
      expect(h).toMatchObject({ actor_name: 'Jun Ramos', actor_role: 'COLLECTIONS', from_status: null, to_status: 'OPEN' });
    });

    it.each([
      ['amount "abc"', { amountCentavos: 'abc', payBy: plusDays(TODAY, 7) }],
      ['amount 100.5', { amountCentavos: 100.5, payBy: plusDays(TODAY, 7) }],
      ['payBy "next week"', { amountCentavos: 100, payBy: 'next week' }],
      ['an impossible date', { amountCentavos: 100, payBy: '2026-02-30' }],
      ['a missing payBy', { amountCentavos: 100 }],
      ['a missing amount', { payBy: plusDays(TODAY, 7) }],
    ])('rejects %s with 400 and stores nothing', async (_l, body) => {
      const { id } = await freshLoan();
      const res = await post(id, body).expect(400);
      expect(res.body).toMatchObject({ status: 400 });
      expect(await promiseCount(id)).toBe(0);
      expect(await historyCount(id)).toBe(0);
    });

    it.each([['loan officer', SEED.staff.paolo], ['approver', SEED.staff.rina]])('refuses the %s with 403 and stores nothing', async (_l, staff) => {
      const { id, overdue } = await freshLoan();
      await post(id, { amountCentavos: overdue, payBy: plusDays(TODAY, 7) }, await tokenFor(ctx, staff)).expect(403);
      expect(await promiseCount(id)).toBe(0);
    });
  });

  describe('amount', () => {
    it('refuses 0 and overdue + 1 with /problems/promise-amount, accepts exactly overdue', async () => {
      const { id, overdue } = await freshLoan();
      const payBy = plusDays(TODAY, 7);
      for (const amountCentavos of [0, overdue + 1]) {
        const res = await post(id, { amountCentavos, payBy }).expect(422);
        expect(res.body.type).toContain('/problems/promise-amount');
      }
      expect(await promiseCount(id)).toBe(0);
      await post(id, { amountCentavos: overdue, payBy }).expect(201);
    });
  });

  describe('date', () => {
    it.each([[-1, 422], [0, 201], [14, 201], [15, 422]])('payBy at business date %i days gives %i', async (offset, status) => {
      const { id, overdue } = await freshLoan();
      const res = await post(id, { amountCentavos: overdue, payBy: plusDays(TODAY, offset) }).expect(status);
      if (status === 422) {
        expect(res.body.type).toContain('/problems/promise-date');
        expect(await promiseCount(id)).toBe(0);
      }
    });
  });

  describe('one open promise per loan', () => {
    it('refuses a second OPEN promise with /problems/promise-open and keeps the count', async () => {
      const { id, overdue } = await freshLoan();
      await post(id, { amountCentavos: 100, payBy: plusDays(TODAY, 7) }).expect(201);
      const res = await post(id, { amountCentavos: overdue, payBy: plusDays(TODAY, 7) }).expect(422);
      expect(res.body.type).toContain('/problems/promise-open');
      expect(await promiseCount(id)).toBe(1);
      expect(await historyCount(id)).toBe(1);
      expect((await view(id)).promises).toHaveLength(1);
    });

    it('serialises concurrent promises on the loan lock: one 201, the rest 422', async () => {
      const { id } = await freshLoan();
      const results = await Promise.all([1, 2, 3].map(() => post(id, { amountCentavos: 100, payBy: plusDays(TODAY, 7) })));
      expect(results.map((r) => r.status).sort()).toEqual([201, 422, 422]);
      expect(await promiseCount(id)).toBe(1);
    });
  });

  describe('delinquency', () => {
    it('refuses a current loan with /problems/not-delinquent', async () => {
      const id = await cloneLoan({ current: true });
      const res = await post(id, { amountCentavos: 100, payBy: plusDays(TODAY, 7) }).expect(422);
      expect(res.body.type).toContain('/problems/not-delinquent');
      expect(await promiseCount(id)).toBe(0);
    });

    it('returns 404 with problem details for an unknown loan and stores nothing', async () => {
      const before = Number((await ctx.ds.query('SELECT count(*)::int AS n FROM promise_to_pay'))[0].n);
      const res = await post(randomUUID(), { amountCentavos: 100, payBy: plusDays(TODAY, 7) }).expect(404);
      expect(res.body).toMatchObject({ status: 404 });
      expect(Number((await ctx.ds.query('SELECT count(*)::int AS n FROM promise_to_pay'))[0].n)).toBe(before);
    });
  });

  describe('a promise is not a contact', () => {
    it('is accepted at 21:15 Manila', async () => {
      const { id, overdue } = await freshLoan();
      setClock(manila(TODAY, '21:15'));
      await post(id, { amountCentavos: overdue, payBy: plusDays(TODAY, 7) }).expect(201);
    });

    it('does not use up the daily contact limit: 2 contacts, a promise, then a 3rd contact is accepted', async () => {
      const { id } = await freshLoan();
      await postContact(id).expect(201);
      await postContact(id).expect(201);
      await post(id, { amountCentavos: 100, payBy: plusDays(TODAY, 7) }).expect(201);
      await postContact(id).expect(201);
      const v = await view(id);
      expect(v.contactRules.contactsToday).toBe(3);
      expect(v.history.filter((h: { automated: boolean }) => !h.automated)).toHaveLength(3);
    });
  });

  describe('derived status', () => {
    it('is OPEN on payBy and BROKEN the day after', async () => {
      const { id, overdue } = await freshLoan();
      const payBy = plusDays(TODAY, 7);
      await post(id, { amountCentavos: overdue, payBy }).expect(201);
      setClock(manila(payBy, '12:00'));
      expect((await view(id)).promises[0].status).toBe('OPEN');
      setClock(manila(plusDays(payBy, 1), '12:00'));
      expect((await view(id)).promises[0].status).toBe('BROKEN');
    });

    it('is KEPT once the overdue amount drops by at least the amount, even after payBy', async () => {
      const { id, overdue } = await freshLoan();
      const payBy = plusDays(TODAY, 7);
      await post(id, { amountCentavos: overdue, payBy }).expect(201);
      const due = (await ctx.ds.getRepository(InstallmentRow).find({ where: { loanAccountId: id } }))
        .filter((i) => i.dueDate < TODAY && i.paidCentavos < i.totalCentavos).sort((a, b) => a.number - b.number);
      expect(due.length).toBeGreaterThan(1);
      // Paying only the first overdue installment drops the overdue amount by less than the promise.
      await ctx.ds.getRepository(InstallmentRow).update({ loanAccountId: id, number: due[0].number }, { paidCentavos: due[0].totalCentavos });
      expect((await view(id)).promises[0].status).toBe('OPEN');
      for (const i of due) await ctx.ds.getRepository(InstallmentRow).update({ loanAccountId: id, number: i.number }, { paidCentavos: i.totalCentavos });
      expect((await view(id)).promises[0].status).toBe('KEPT');
      setClock(manila(plusDays(payBy, 1), '12:00'));
      expect((await view(id)).promises[0].status).toBe('KEPT');
    });

    it('lists promises newest first and allows a new one once the latest has turned BROKEN', async () => {
      const { id } = await freshLoan();
      await post(id, { amountCentavos: 100, payBy: plusDays(TODAY, 1) }).expect(201);
      setClock(manila(plusDays(TODAY, 2), '10:00'));
      await post(id, { amountCentavos: 100, payBy: plusDays(TODAY, 5) }).expect(201);
      const v = await view(id);
      expect(v.promises.map((p: { status: string }) => p.status)).toEqual(['OPEN', 'BROKEN']);
    });
  });

  describe('seeded queue', () => {
    it('shows Lorna as Escalated with a BROKEN promise and Teresa with none', async () => {
      const res = await ctx.http().get('/collections/queue').set('Authorization', `Bearer ${jun}`).expect(200);
      const rowOf = (name: string) => res.body.find((r: { borrowerName: string }) => r.borrowerName === name);
      expect(rowOf('Lorna Medina')).toMatchObject({ escalated: true, promise: { status: 'BROKEN', payBy: plusDays(TODAY, -3) } });
      expect(Number.isInteger(rowOf('Lorna Medina').promise.amountCentavos)).toBe(true);
      expect(rowOf('Teresa Villanueva')).toMatchObject({ promise: null, escalated: false });
      expect(await historyCount(lornaId)).toBe(1);
    });

    it('refuses a direct UPDATE or DELETE on promise_to_pay', async () => {
      await expect(ctx.ds.query(`UPDATE promise_to_pay SET amount_centavos = 1 WHERE loan_account_id = $1`, [lornaId])).rejects.toThrow();
      await expect(ctx.ds.query('DELETE FROM promise_to_pay WHERE loan_account_id = $1', [lornaId])).rejects.toThrow();
    });

    it('is idempotent: seeding again adds no promise', async () => {
      const before = await promiseCount(lornaId);
      await seedLornaPromise(ctx.ds, TODAY, SEED.staff.jun);
      expect(await promiseCount(lornaId)).toBe(before);
    });
  });

  // Last on purpose: this records a new OPEN promise on the seeded Lorna loan, so it must run after the seeded-queue checks.
  describe('after a broken promise', () => {
    it("accepts a valid promise on Lorna's loan (latest is BROKEN) and then shows her as no longer escalated", async () => {
      const v = await view(lornaId);
      expect(v.promises[0].status).toBe('BROKEN');
      const res = await post(lornaId, { amountCentavos: 100, payBy: plusDays(TODAY, 7) }).expect(201);
      expect(res.body.status).toBe('OPEN');
      const queue = (await ctx.http().get('/collections/queue').set('Authorization', `Bearer ${jun}`).expect(200)).body;
      expect(queue.find((r: { borrowerName: string }) => r.borrowerName === 'Lorna Medina')).toMatchObject({ escalated: false, promise: { status: 'OPEN' } });
    });
  });
});

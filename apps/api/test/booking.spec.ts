import { randomUUID } from 'crypto';
import {
  addMonths, CORE_BANKING, CoreBankingSimulator, DisbursementSimulator, IdempotencyService, manilaToday, STALE_IN_PROGRESS_SECONDS,
} from '@wb-lending/base';
import { createApplicationWithDocs, createTestApp, resetCases, SEED, signOffer, TestCtx, tokenFor } from './helpers';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('loan-booking and core-banking-simulator', () => {
  let ctx: TestCtx;
  let paolo: string;
  let rina: string;
  let marco: string;
  let ella: string;
  let leo: string;
  let slowCoreMs = 0;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const pesos = (n: number) => n * 100;
  const key = () => randomUUID();

  const setMode = (svc: 'core-banking' | 'disbursement', mode: string) =>
    ctx.http().put(`/simulators/${svc}`).set(auth(leo)).send({ mode });

  /** F1: Maria, auto-approved, then she accepts the offer and signs (booking needs SIGNED). */
  const maria = async () => {
    const id = (await createApplicationWithDocs(ctx, paolo)).body.id as string;
    await signOffer(ctx, id);
    return id;
  };
  /** F2: Joel, referred, counter-offer ₱120,000 / 36 approved by Rina. */
  const joel = async () => {
    const id = (
      await createApplicationWithDocs(ctx, paolo, { applicantId: SEED.applicant.joel, amount: pesos(200_000), tenorMonths: 36 })
    ).body.id as string;
    await ctx
      .http()
      .post(`/applications/${id}/recommendation`)
      .set(auth(paolo))
      .send({ action: 'COUNTER_OFFER', amount: pesos(120_000), tenorMonths: 36, reasonCode: 'RR_REDUCED_EXPOSURE' })
      .expect(200);
    await ctx.http().post(`/applications/${id}/approval`).set(auth(rina)).send({ action: 'APPROVE' }).expect(200);
    await signOffer(ctx, id, SEED.applicant.joel);
    return id;
  };

  const prepare = (id: string, token = marco, k: string | null = key()) => {
    const r = ctx.http().post(`/applications/${id}/booking`).set(auth(token));
    return k ? r.set('Idempotency-Key', k) : r;
  };
  const check = (id: string, body: object = { action: 'CONFIRM' }, token = ella, k: string | null = key()) => {
    const r = ctx.http().post(`/applications/${id}/booking/check`).set(auth(token));
    return (k ? r.set('Idempotency-Key', k) : r).send(body);
  };
  const view = async (id: string) => (await ctx.http().get(`/applications/${id}`).set(auth(paolo)).expect(200)).body;
  const n = async (table: string) => (await ctx.ds.query(`SELECT count(*)::int AS n FROM ${table}`))[0].n as number;
  const prepared = async (id: string) => {
    await prepare(id).expect(200);
    return id;
  };

  beforeAll(async () => {
    process.env.CORE_TIMEOUT_MS = '300';
    ctx = await createTestApp((b) =>
      b.overrideProvider(CORE_BANKING).useFactory({
        inject: [CoreBankingSimulator],
        factory: (sim: CoreBankingSimulator) => ({
          openAccount: async (r: Parameters<CoreBankingSimulator['openAccount']>[0]) => {
            if (slowCoreMs) await sleep(slowCoreMs);
            return sim.openAccount(r);
          },
        }),
      }),
    );
    [paolo, rina, marco, ella] = await Promise.all(
      [SEED.staff.paolo, SEED.staff.rina, SEED.staff.marco, SEED.staff.ella].map((id) => tokenFor(ctx, id)),
    );
    leo = await tokenFor(ctx, SEED.staff.leo);
  });
  beforeEach(async () => {
    await resetCases(ctx.ds);
    slowCoreMs = 0;
    await setMode('core-banking', 'NORMAL').expect(200);
    await setMode('disbursement', 'NORMAL').expect(200);
  });
  afterAll(async () => {
    delete process.env.CORE_TIMEOUT_MS;
    await ctx.app.close();
  });

  describe('Simulator switches', () => {
    it('Set outage', async () => {
      await setMode('core-banking', 'OUTAGE').expect(200);
      expect((await ctx.http().get('/simulators/core-banking').set(auth(leo))).body).toEqual({ mode: 'OUTAGE' });
      await setMode('disbursement', 'TIMEOUT').expect(200);
      expect((await ctx.http().get('/simulators/disbursement').set(auth(leo))).body).toEqual({ mode: 'TIMEOUT' });
    });

    it('Unknown mode', async () => {
      const res = await setMode('disbursement', 'BROKEN').expect(400);
      expect(res.body).toMatchObject({ status: 400 });
      expect((await ctx.http().get('/simulators/disbursement').set(auth(leo))).body).toEqual({ mode: 'NORMAL' });
    });

    it('Not signed in', async () => {
      await ctx.http().get('/simulators/core-banking').expect(401);
      await ctx.http().put('/simulators/disbursement').send({ mode: 'OUTAGE' }).expect(401);
    });
  });

  describe('Loan ops prepares booking', () => {
    it('F1 prepare', async () => {
      const id = await maria();
      const res = await prepare(id).expect(200);
      expect(res.body.application.status).toBe('PENDING_CHECKER');
      expect(res.body.bookingRequest).toMatchObject({
        status: 'PENDING',
        amount: 15000000,
        tenorMonths: 24,
        grade: 'A',
        monthlyRateBps: 120,
        totalInterestCentavos: 4320000,
        processingFeeCentavos: 300000,
        totalRepayableCentavos: 19320000,
        firstDueDate: addMonths(manilaToday(), 1),
      });
    });

    it('F2 prepare uses the counter-offer', async () => {
      const id = await joel();
      const res = await prepare(id).expect(200);
      expect(res.body.bookingRequest).toMatchObject({ amount: 12000000, tenorMonths: 36, grade: 'C' });
    });

    it('Checklist incomplete', async () => {
      const id = await maria();
      await ctx.ds.query(`UPDATE document SET application_id = NULL WHERE application_id = $1 AND type = 'PAYSLIP'`, [id]);
      const res = await prepare(id).expect(422);
      expect(res.body).toMatchObject({ status: 422 });
      const text = JSON.stringify(res.body);
      expect(text).toContain('Required documents attached');
      expect(text).toContain('Payslip (latest month)');
      expect((await view(id)).application.status).toBe('SIGNED');
      expect(await n('booking_request')).toBe(0);
    });

    it('Prepare on wrong status', async () => {
      const referred = (
        await createApplicationWithDocs(ctx, paolo, { applicantId: SEED.applicant.joel, amount: pesos(200_000), tenorMonths: 36 })
      ).body.id;
      const res = await prepare(referred).expect(409);
      expect(res.body).toMatchObject({ status: 409 });
    });

    it('Only loan ops prepares', async () => {
      const id = await maria();
      for (const t of [paolo, rina, ella]) expect((await prepare(id, t).expect(403)).body.status).toBe(403);
      expect((await view(id)).application.status).toBe('SIGNED');
    });

    it('Missing key', async () => {
      const id = await maria();
      const res = await prepare(id, marco, null).expect(400);
      expect(res.body).toMatchObject({ status: 400 });
      expect((await view(id)).application.status).toBe('SIGNED');
    });
  });

  describe('Supervisor checks booking', () => {
    it('F1 confirm', async () => {
      const id = await prepared(await maria());
      const res = await check(id).expect(200);
      expect(res.body.application.status).toBe('DISBURSED');
      expect(res.body.loanAccount.accountNumber).toMatch(/^LN-\d+$/);
      expect(res.body.schedule).toHaveLength(24);
      expect(res.body.disbursement).toMatchObject({ amountCentavos: 14700000 });
      expect(res.body.disbursement.reference).toMatch(/^DSB-\d+$/);
      expect(await n('loan_account')).toBe(1);
      expect(await n('disbursement')).toBe(1);
    });

    it('Reject', async () => {
      const id = await prepared(await maria());
      const res = await check(id, { action: 'REJECT', note: 'Wrong first due date' }).expect(200);
      expect(res.body.application.status).toBe('SIGNED');
      expect(await n('loan_account')).toBe(0);
      await prepare(id).expect(200);
      expect((await view(id)).application.status).toBe('PENDING_CHECKER');
    });

    it('Reject needs a note', async () => {
      const id = await prepared(await maria());
      const res = await check(id, { action: 'REJECT' }).expect(422);
      expect(res.body).toMatchObject({ status: 422 });
      expect((await view(id)).application.status).toBe('PENDING_CHECKER');
    });

    it('Only supervisors check', async () => {
      const id = await prepared(await maria());
      for (const t of [paolo, rina, marco]) expect((await check(id, { action: 'CONFIRM' }, t).expect(403)).body.status).toBe(403);
    });

    it('Preparer cannot check', async () => {
      const id = await maria();
      await ctx.ds.query(
        `INSERT INTO booking_request (application_id, prepared_by, amount_centavos, tenor_months, grade, monthly_rate_bps,
           total_interest_centavos, processing_fee_centavos, total_repayable_centavos, first_due_date, status)
         VALUES ($1, $2, 15000000, 24, 'A', 120, 4320000, 300000, 19320000, '2026-12-28', 'PENDING')`,
        [id, SEED.staff.ella],
      );
      await ctx.ds.query(`UPDATE application SET status = 'PENDING_CHECKER' WHERE id = $1`, [id]);
      for (const body of [{ action: 'CONFIRM' }, { action: 'REJECT', note: 'x' }]) {
        const res = await check(id, body).expect(403);
        expect(res.body.type).toBe('/problems/maker-checker');
      }
      expect((await view(id)).application.status).toBe('PENDING_CHECKER');
      expect(await n('loan_account')).toBe(0);
    });
  });

  describe('Exact schedule', () => {
    it('F2 schedule totals', async () => {
      const id = await prepared(await joel());
      const res = await check(id).expect(200);
      const { schedule, loanAccount } = res.body;
      expect(schedule).toHaveLength(36);
      for (const i of schedule) {
        for (const v of [i.principalCentavos, i.interestCentavos, i.totalCentavos]) expect(Number.isInteger(v)).toBe(true);
      }
      const sum = schedule.reduce((s: number, i: { totalCentavos: number }) => s + i.totalCentavos, 0);
      expect(sum).toBe(loanAccount.totalRepayableCentavos);
      expect(loanAccount.totalRepayableCentavos).toBe(12000000 + loanAccount.totalInterestCentavos);
      const regular = new Set(schedule.slice(0, 35).map((i: { totalCentavos: number }) => i.totalCentavos));
      expect(regular.size).toBe(1);
    });
  });

  describe('Idempotent booking requests', () => {
    it('Repeat confirm', async () => {
      const id = await prepared(await maria());
      const k = key();
      const a = await check(id, { action: 'CONFIRM' }, ella, k).expect(200);
      const b = await check(id, { action: 'CONFIRM' }, ella, k).expect(200);
      expect(b.body).toEqual(a.body);
      expect(await n('loan_account')).toBe(1);
      expect(await n('disbursement')).toBe(1);
    });

    it('Repeat prepare', async () => {
      const id = await maria();
      const k = key();
      const a = await prepare(id, marco, k).expect(200);
      const b = await prepare(id, marco, k).expect(200);
      expect(b.body).toEqual(a.body);
      expect(await n('booking_request')).toBe(1);
    });

    it('Key reused with a different body', async () => {
      const id = await prepared(await maria());
      const k = key();
      await check(id, { action: 'CONFIRM' }, ella, k).expect(200);
      const res = await check(id, { action: 'REJECT', note: 'no' }, ella, k).expect(422);
      expect(res.body.type).toBe('/problems/idempotency-key-reused');
      expect((await view(id)).application.status).toBe('DISBURSED');
    });

    it('Concurrent confirms', async () => {
      slowCoreMs = 200;
      const id = await prepared(await maria());
      const [a, b] = await Promise.all([check(id), check(id)]);
      const statuses = [a.status, b.status].sort();
      expect(statuses).toEqual([200, 409]);
      const loser = a.status === 409 ? a : b;
      expect(loser.body.type).toBe('/problems/booking-in-progress');
      expect(await n('loan_account')).toBe(1);
      expect(await n('disbursement')).toBe(1);
      expect((await view(id)).application.status).toBe('DISBURSED');
    });

    it('Same key while in progress', async () => {
      const id = await prepared(await maria());
      await setMode('disbursement', 'TIMEOUT').expect(200);
      const k = key();
      const first = check(id, { action: 'CONFIRM' }, ella, k).then((r) => r);
      await sleep(100);
      const second = await check(id, { action: 'CONFIRM' }, ella, k).expect(409);
      expect(second.body.type).toBe('/problems/idempotency-in-progress');
      expect((await first).status).toBe(503);
    });

    it('Same key after a failure replays it', async () => {
      const id = await prepared(await maria());
      await setMode('core-banking', 'OUTAGE').expect(200);
      const k = key();
      const a = await check(id, { action: 'CONFIRM' }, ella, k).expect(503);
      await setMode('core-banking', 'NORMAL').expect(200);
      const b = await check(id, { action: 'CONFIRM' }, ella, k).expect(503);
      expect(b.body).toEqual(a.body);
      expect((await view(id)).application.status).toBe('PENDING_CHECKER');
      expect(await n('loan_account')).toBe(0);
    });

    it('Stale in-progress key is taken over', async () => {
      const svc = ctx.app.get(IdempotencyService);
      const actor = SEED.staff.ella;
      const run = (fn: () => Promise<unknown>) => svc.run('stale-key', 'check:x', actor, { a: 1 }, '/x', fn);
      // A running request (fresh IN_PROGRESS row) blocks the same key.
      let release!: () => void;
      const first = run(() => new Promise((res) => (release = () => res({ ok: 1 }))));
      await sleep(50);
      await expect(run(async () => ({ ok: 2 }))).rejects.toMatchObject({ status: 409 });
      // Simulate a crash: the row is old, so the same key can take over and run again.
      await ctx.ds.query(
        `UPDATE idempotency_record SET updated_at = now() - make_interval(secs => $1) WHERE key = 'stale-key'`,
        [STALE_IN_PROGRESS_SECONDS + 5],
      );
      const taken = await run(async () => ({ ok: 3 }));
      expect(taken).toEqual({ status: 200, body: { ok: 3 } });
      release();
      await first;
    });
  });

  describe('Safe retry after a failed booking', () => {
    it('Core banking outage, then retry', async () => {
      const id = await prepared(await maria());
      await setMode('core-banking', 'OUTAGE').expect(200);
      const fail = await check(id).expect(503);
      expect(fail.body.type).toBe('/problems/service-unavailable');
      const v = await view(id);
      expect(v.application.status).toBe('PENDING_CHECKER');
      expect(v.bookingRequest.lastError).toBe('core banking unavailable');
      expect(v.history.map((h: { action: string }) => h.action)).toContain('Booking failed: core banking unavailable');

      await setMode('core-banking', 'NORMAL').expect(200);
      const ok = await check(id).expect(200);
      expect(ok.body.application.status).toBe('DISBURSED');
      expect(await n('loan_account')).toBe(1);
      expect(await n('disbursement')).toBe(1);
    });

    it('Disbursement fails after the account is opened', async () => {
      const id = await prepared(await maria());
      await setMode('disbursement', 'TIMEOUT').expect(200);
      const started = Date.now();
      await check(id).expect(503);
      expect(Date.now() - started).toBeLessThan(300 + 500);
      expect(await n('loan_account')).toBe(1);
      expect(await n('disbursement')).toBe(0);
      const before = (await view(id)).loanAccount.accountNumber;
      expect((await view(id)).application.status).toBe('PENDING_CHECKER');

      await setMode('disbursement', 'NORMAL').expect(200);
      const ok = await check(id).expect(200);
      expect(ok.body.application.status).toBe('DISBURSED');
      expect(ok.body.loanAccount.accountNumber).toBe(before);
      expect(await n('loan_account')).toBe(1);
      expect(await n('disbursement')).toBe(1);
    });

    it('Reject during or after a failed confirm', async () => {
      const id = await prepared(await maria());
      await setMode('disbursement', 'OUTAGE').expect(200);
      await check(id).expect(503);
      const account = (await view(id)).loanAccount.accountNumber;
      await check(id, { action: 'REJECT', note: 'change of mind' }).expect(409);
      await prepare(id).expect(409);
      expect((await view(id)).loanAccount.accountNumber).toBe(account);
      expect(await n('loan_account')).toBe(1);
      expect(await n('disbursement')).toBe(0);
    });

    it('Reject after a core outage is also refused', async () => {
      const id = await prepared(await maria());
      await setMode('core-banking', 'OUTAGE').expect(200);
      await check(id).expect(503);
      await check(id, { action: 'REJECT', note: 'x' }).expect(409);
    });
  });

  describe('Booking in history and listing', () => {
    it('F1 history', async () => {
      const id = await prepared(await maria());
      await check(id).expect(200);
      const history = (await view(id)).history as { actorName: string; action: string; fromStatus: string; toStatus: string }[];
      expect(history.slice(-2)).toMatchObject([
        { actorName: 'Marco Bautista', action: 'Booking prepared', fromStatus: 'SIGNED', toStatus: 'PENDING_CHECKER' },
        { actorName: 'Ella Reyes', action: 'Loan booked and disbursed', fromStatus: 'PENDING_CHECKER', toStatus: 'DISBURSED' },
      ]);
    });

    it('Disbursed filter', async () => {
      const m = await prepared(await maria());
      await check(m).expect(200);
      const j = await joel();
      const res = await ctx.http().get('/applications?status=DISBURSED').set(auth(paolo)).expect(200);
      const ids = res.body.map((a: { id: string }) => a.id);
      expect(ids).toContain(m);
      expect(ids).not.toContain(j);
      const pending = await ctx.http().get('/applications?status=PENDING_CHECKER').set(auth(paolo)).expect(200);
      expect(pending.body).toHaveLength(0);
    });
  });
});

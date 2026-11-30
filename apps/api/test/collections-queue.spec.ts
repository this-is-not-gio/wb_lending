import { BusinessClock, COLLECTIONS_SEED, manilaDate, seedCollections } from '@wb-lending/base';
import { createTestApp, resetCases, SEED, TestCtx, tokenFor, validApplication } from './helpers';

/** LND-CLX-001/002/003/004: delinquency queue, summary and business clock (openspec change collections-queue). */
describe('collections queue', () => {
  let ctx: TestCtx;
  let jun: string;
  let leo: string;
  const TODAY = '2026-11-29';
  const at = (date: string) => `${date}T02:00:00Z`; // 10:00 Manila
  const plusDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

  beforeAll(async () => {
    ctx = await createTestApp();
    await seedCollections(ctx.ds, TODAY, SEED.staff.marco);
    jun = await tokenFor(ctx, SEED.staff.jun);
    leo = await tokenFor(ctx, SEED.staff.leo);
  });
  beforeEach(() => ctx.app.get(BusinessClock).set(at(TODAY)));
  afterAll(async () => {
    ctx.app.get(BusinessClock).set(null);
    // The delinquent borrowers are not case data; remove them so other suites see only the catalog applicants.
    await resetCases(ctx.ds);
    await ctx.ds.query('DELETE FROM applicant WHERE id = ANY($1)', [Object.values(COLLECTIONS_SEED.applicant)]);
    await ctx.app.close();
  });

  const get = (path: string, token = jun) => ctx.http().get(path).set('Authorization', `Bearer ${token}`);
  const putClock = (now: unknown, token = leo) => ctx.http().put('/simulators/clock').set('Authorization', `Bearer ${token}`).send({ now });

  describe('staff access', () => {
    it('Jun Ramos signs in with role COLLECTIONS', async () => {
      const res = await ctx.http().post('/auth/demo-login').send({ userId: SEED.staff.jun }).expect(200);
      const payload = JSON.parse(Buffer.from(res.body.accessToken.split('.')[1], 'base64url').toString());
      expect(payload.role).toBe('COLLECTIONS');
    });
    it('collections cannot create an application', async () => {
      await ctx.http().post('/applications').set('Authorization', `Bearer ${jun}`).send({ ...validApplication(), documentIds: [] }).expect(403);
    });
  });

  describe('GET /collections/queue', () => {
    it('lists the seeded loans most late first, with bucket and next action', async () => {
      const res = await get('/collections/queue').expect(200);
      expect(res.body.map((r: { borrowerName: string; dpd: number }) => [r.borrowerName, r.dpd])).toEqual([
        ['Arnel Pascual', 128], ['Lorna Medina', 63], ['Teresa Villanueva', 34], ['Edwin Salazar', 12],
      ]);
      const teresa = res.body[2];
      expect(teresa).toMatchObject({ bucket: '31-60', nextAction: 'Call and request promise to pay', accountNumber: 'LN-90001' });
      expect(Number.isInteger(teresa.overdueCentavos) && teresa.overdueCentavos > 0).toBe(true);
    });

    it("shows Teresa's automated SMS reminder as latest activity", async () => {
      const res = await get('/collections/queue').expect(200);
      const teresa = res.body.find((r: { borrowerName: string }) => r.borrowerName === 'Teresa Villanueva');
      expect(teresa.latestActivity).toMatchObject({ channel: 'SMS', summary: 'SMS reminder sent', automated: true });
    });

    it('excludes loans with nothing past due', async () => {
      // Before every seeded first-unpaid due date, no loan is late.
      await putClock(at(plusDays(TODAY, -200))).expect(200);
      expect((await get('/collections/queue').expect(200)).body).toEqual([]);
      await putClock(at(TODAY)).expect(200);
      expect((await get('/collections/queue').expect(200)).body).toHaveLength(4);
    });

    it.each([
      ['loan officer', SEED.staff.paolo], ['approver', SEED.staff.rina], ['loan ops', SEED.staff.marco], ['loan ops supervisor', SEED.staff.ella],
    ])('refuses the %s with 403', async (_label, id) => {
      await get('/collections/queue', await tokenFor(ctx, id)).expect(403);
    });
  });

  describe('GET /collections/summary', () => {
    it('has one seeded loan per bucket', async () => {
      const res = await get('/collections/summary').expect(200);
      expect(res.body.buckets.map((b: { bucket: string; count: number }) => [b.bucket, b.count])).toEqual([
        ['1-30', 1], ['31-60', 1], ['61-90', 1], ['90+', 1],
      ]);
      expect(res.body.totalCount).toBe(4);
    });

    it('returns an empty bucket with zeros', async () => {
      await putClock(at(plusDays(TODAY, 30))).expect(200);
      const res = await get('/collections/summary').expect(200);
      // 30 days on, Edwin (12 -> 42) leaves 1-30 and no seeded loan is in it.
      expect(res.body.buckets.find((b: { bucket: string }) => b.bucket === '1-30')).toEqual({ bucket: '1-30', count: 0, overdueCentavos: 0 });
      expect(res.body.buckets).toHaveLength(4);
    });

    it('refuses the approver with 403', async () => {
      await get('/collections/summary', await tokenFor(ctx, SEED.staff.rina)).expect(403);
    });
  });

  describe('business clock', () => {
    it('moving the clock 10 days moves DPD by 10', async () => {
      await putClock(at(plusDays(TODAY, 10))).expect(200);
      const res = await get('/collections/queue').expect(200);
      expect(res.body.find((r: { borrowerName: string }) => r.borrowerName === 'Teresa Villanueva').dpd).toBe(44);
    });

    it('null returns to real time', async () => {
      const res = await putClock(null).expect(200);
      expect(res.body.overridden).toBe(false);
      expect((await get('/simulators/clock', leo).expect(200)).body).toMatchObject({ overridden: false, businessDate: manilaDate(new Date()) });
    });

    it('refuses an invalid value with problem details and leaves the clock unchanged', async () => {
      const res = await putClock('not-a-date').expect(400);
      expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
      expect(res.body).toMatchObject({ status: 400 });
      expect((await get('/simulators/clock', leo).expect(200)).body).toMatchObject({ overridden: true, businessDate: TODAY });
    });

    it('only the tenant administrator may read or set the clock', async () => {
      await get('/simulators/clock', await tokenFor(ctx, SEED.staff.paolo)).expect(403);
      await get('/simulators/clock', jun).expect(403);
      await putClock(null, jun).expect(403);
    });

    it('refuses calls without a token', async () => {
      await ctx.http().get('/simulators/clock').expect(401);
      await ctx.http().put('/simulators/clock').send({ now: null }).expect(401);
    });
  });
});

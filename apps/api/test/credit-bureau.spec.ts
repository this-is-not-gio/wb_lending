import { createTestApp, SEED, TestCtx, tokenFor } from './helpers';

describe('credit-bureau-simulator', () => {
  let ctx: TestCtx;
  let token: string;
  const auth = () => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    delete process.env.BUREAU_MODE;
    ctx = await createTestApp();
    token = await tokenFor(ctx, SEED.staff.paolo);
  });
  afterAll(() => ctx.app.close());

  it('Default mode is NORMAL when BUREAU_MODE is not set', async () => {
    const res = await ctx.http().get('/simulators/credit-bureau').set(auth()).expect(200);
    expect(res.body).toEqual({ mode: 'NORMAL' });
  });

  it('Set outage, then read it back', async () => {
    await ctx.http().put('/simulators/credit-bureau').set(auth()).send({ mode: 'OUTAGE' }).expect(200);
    expect((await ctx.http().get('/simulators/credit-bureau').set(auth()).expect(200)).body).toEqual({ mode: 'OUTAGE' });
    await ctx.http().put('/simulators/credit-bureau').set(auth()).send({ mode: 'NORMAL' }).expect(200);
  });

  it('Any signed-in role may use the switch', async () => {
    for (const id of Object.values(SEED.staff)) {
      const t = await tokenFor(ctx, id);
      await ctx.http().put('/simulators/credit-bureau').set({ Authorization: `Bearer ${t}` }).send({ mode: 'NORMAL' }).expect(200);
    }
  });

  it('Unknown mode is rejected and the mode is unchanged', async () => {
    await ctx.http().put('/simulators/credit-bureau').set(auth()).send({ mode: 'TIMEOUT' }).expect(200);
    const res = await ctx.http().put('/simulators/credit-bureau').set(auth()).send({ mode: 'BROKEN' }).expect(400);
    expect(res.body).toMatchObject({ status: 400 });
    expect((await ctx.http().get('/simulators/credit-bureau').set(auth())).body).toEqual({ mode: 'TIMEOUT' });
    await ctx.http().put('/simulators/credit-bureau').set(auth()).send({ mode: 'NORMAL' }).expect(200);
  });

  it('Not signed in', async () => {
    await ctx.http().put('/simulators/credit-bureau').send({ mode: 'OUTAGE' }).expect(401);
    await ctx.http().get('/simulators/credit-bureau').expect(401);
  });
});

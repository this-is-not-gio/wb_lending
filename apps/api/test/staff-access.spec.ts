import { createTestApp, SEED, TestCtx, applicationCount, tokenFor, applicationBody, createApplicationWithDocs } from './helpers';

describe('staff-access', () => {
  let ctx: TestCtx;
  beforeAll(async () => (ctx = await createTestApp()));
  afterAll(() => ctx.app.close());

  it('Sign in as a seeded user', async () => {
    const res = await ctx.http().post('/auth/demo-login').send({ userId: SEED.staff.paolo }).expect(200);
    expect(res.body.user).toEqual({ id: SEED.staff.paolo, name: 'Paolo Tan', role: 'LOAN_OFFICER' });
    const me = await ctx.http().get('/auth/me').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
    expect(me.body).toMatchObject({ name: 'Paolo Tan', role: 'LOAN_OFFICER' });
  });

  it('Unknown user cannot sign in', async () => {
    const res = await ctx
      .http()
      .post('/auth/demo-login')
      .send({ userId: '99999999-0000-4000-8000-000000000000' })
      .expect(401);
    expect(res.body).toMatchObject({ status: 401, title: 'Unauthorized' });
    expect(res.body.accessToken).toBeUndefined();
  });

  it('Decision engine cannot sign in', async () => {
    const res = await ctx
      .http()
      .post('/auth/demo-login')
      .send({ userId: '00000000-0000-4000-8000-000000000000' })
      .expect(401);
    expect(res.body).toMatchObject({ status: 401, title: 'Unauthorized' });
    expect(res.body.accessToken).toBeUndefined();
  });

  describe('Missing or invalid token', () => {
    const endpoints: [string, string][] = [
      ['get', '/auth/me'],
      ['get', '/products'],
      ['get', '/applicants'],
      ['get', '/applications'],
      ['post', '/applications'],
      ['post', `/applications/${SEED.applicant.maria}/decision`],
      ['get', '/simulators/credit-bureau'],
      ['put', '/simulators/credit-bureau'],
      ['get', `/applications/${SEED.applicant.maria}`],
    ];
    it.each(endpoints)('%s %s without a token → 401', async (method, path) => {
      const res = await (ctx.http() as any)[method](path).expect(401);
      expect(res.body).toMatchObject({ status: 401 });
      expect(res.headers['content-type']).toContain('application/problem+json');
    });

    it('tampered token → 401', async () => {
      const token = await tokenFor(ctx, SEED.staff.rina);
      const [h, p, s] = token.split('.');
      const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
      payload.role = 'LOAN_OFFICER';
      const forged = [h, Buffer.from(JSON.stringify(payload)).toString('base64url'), s].join('.');
      await ctx.http().get('/auth/me').set('Authorization', `Bearer ${forged}`).expect(401);
    });

    it('expired token → 401', async () => {
      const { JwtService } = await import('@nestjs/jwt');
      const expired = await ctx.app.get(JwtService).signAsync(
        { sub: SEED.staff.paolo, name: 'Paolo Tan', role: 'LOAN_OFFICER' },
        { expiresIn: -10 },
      );
      await ctx.http().get('/auth/me').set('Authorization', `Bearer ${expired}`).expect(401);
    });
  });

  it.each([
    ['approver', SEED.staff.rina],
    ['loan operations', SEED.staff.marco],
    ['loan operations supervisor', SEED.staff.ella],
  ])('Non-officer cannot create an application (%s)', async (_label, userId) => {
    const before = await applicationCount(ctx.ds);
    const token = await tokenFor(ctx, userId);
    const officerToken = await tokenFor(ctx, SEED.staff.paolo);
    const res = await ctx
      .http()
      .post('/applications')
      .set('Authorization', `Bearer ${token}`)
      .send(await applicationBody(ctx, officerToken))
      .expect(403);
    // Forbidden response body
    expect(res.body).toMatchObject({ status: 403, title: 'Forbidden' });
    expect(res.body.detail).toBeTruthy();
    expect(JSON.stringify(res.body)).not.toMatch(/stack|at .*\.ts/);
    expect(await applicationCount(ctx.ds)).toBe(before);
  });

  it('Officer can create an application', async () => {
    const token = await tokenFor(ctx, SEED.staff.paolo);
    await createApplicationWithDocs(ctx, token);
  });

  it('every case-working role can list applications (tenant admin and credit risk are deny-by-default)', async () => {
    for (const id of Object.values(SEED.staff).filter((s) => s !== SEED.staff.leo && s !== SEED.staff.celia)) {
      const token = await tokenFor(ctx, id);
      await ctx.http().get('/applications').set('Authorization', `Bearer ${token}`).expect(200);
    }
  });

  describe('Tenant administrator', () => {
    let leo: string;
    const auth = () => ({ Authorization: `Bearer ${leo}` });
    beforeAll(async () => {
      leo = await tokenFor(ctx, SEED.staff.leo);
    });

    it('Sign in as the tenant administrator', async () => {
      const res = await ctx.http().post('/auth/demo-login').send({ userId: SEED.staff.leo }).expect(200);
      expect(res.body.user).toEqual({ id: SEED.staff.leo, name: 'Leo Santiago', role: 'TENANT_ADMIN' });
    });

    it('Tenant administrator cannot read cases', async () => {
      const res = await ctx.http().get('/applications').set(auth()).expect(403);
      expect(res.body).toMatchObject({ status: 403 });
      await ctx.http().get(`/applications/${SEED.applicant.maria}`).set(auth()).expect(403);
    });

    it('Unlisted route refused', async () => {
      for (const path of ['/products', '/applicants', '/applications/drafts']) {
        const res = await ctx.http().get(path).set(auth()).expect(403);
        expect(res.body).toMatchObject({ status: 403 });
      }
    });

    it('Own identity allowed', async () => {
      const res = await ctx.http().get('/auth/me').set(auth()).expect(200);
      expect(res.body).toMatchObject({ id: SEED.staff.leo, role: 'TENANT_ADMIN' });
    });

    it('Other roles keep their access', async () => {
      const paolo = await tokenFor(ctx, SEED.staff.paolo);
      await ctx.http().get('/products').set('Authorization', `Bearer ${paolo}`).expect(200);
    });
  });

  describe('Credit risk', () => {
    let celia: string;
    const auth = () => ({ Authorization: `Bearer ${celia}` });
    beforeAll(async () => {
      celia = await tokenFor(ctx, SEED.staff.celia);
    });

    it('Credit risk identity', async () => {
      const login = await ctx.http().post('/auth/demo-login').send({ userId: SEED.staff.celia }).expect(200);
      expect(login.body.user).toEqual({ id: SEED.staff.celia, name: 'Celia Ortiz', role: 'CREDIT_RISK' });
      const res = await ctx.http().get('/auth/me').set(auth()).expect(200);
      expect(res.body).toMatchObject({ id: SEED.staff.celia, role: 'CREDIT_RISK' });
    });

    it('Credit risk cannot work cases', async () => {
      for (const path of ['/applications', '/products', '/applicants', '/applications/drafts']) {
        const res = await ctx.http().get(path).set(auth()).expect(403);
        expect(res.body).toMatchObject({ status: 403 });
      }
    });

    it('Credit risk reaches the configuration routes that name the role', async () => {
      await ctx.http().get('/config/products').set(auth()).expect(200);
      await ctx.http().get('/config/rule-sets').set(auth()).expect(200);
    });

    it('Other roles keep their access to GET /products; the tenant administrator stays refused', async () => {
      const paolo = await tokenFor(ctx, SEED.staff.paolo);
      await ctx.http().get('/products').set('Authorization', `Bearer ${paolo}`).expect(200);
      const leo = await tokenFor(ctx, SEED.staff.leo);
      await ctx.http().get('/products').set('Authorization', `Bearer ${leo}`).expect(403);
    });
  });

  it('Swagger docs load', async () => {
    await ctx.http().get('/docs').expect(200);
  });
});

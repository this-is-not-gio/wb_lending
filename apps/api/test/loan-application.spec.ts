import { createTestApp, resetCases, SEED, TestCtx, applicationCount, tokenFor, uploadRequiredDocs, validApplication } from './helpers';

describe('loan-application', () => {
  let ctx: TestCtx;
  let officer: string;
  const post = (body: unknown) =>
    ctx.http().post('/applications').set('Authorization', `Bearer ${officer}`).send(body as object);
  /** validApplication() plus freshly uploaded required documents. */
  const valid = async () => ({ ...validApplication(), documentIds: await uploadRequiredDocs(ctx, officer) });
  const get = (path: string) => ctx.http().get(path).set('Authorization', `Bearer ${officer}`);

  beforeAll(async () => {
    ctx = await createTestApp();
    officer = await tokenFor(ctx, SEED.staff.paolo);
  });
  beforeEach(() => resetCases(ctx.ds));
  afterAll(() => ctx.app.close());

  it('Product limits are available', async () => {
    const res = await get('/products').expect(200);
    expect(res.body).toEqual(expect.arrayContaining([
      expect.objectContaining({
        code: 'PL',
        minAmountCentavos: 2000000,
        maxAmountCentavos: 50000000,
        minTenorMonths: 6,
        maxTenorMonths: 36,
        autoApproveLimitCentavos: 30000000,
      }),
    ]));
    expect(res.body.map((p: { code: string }) => p.code).sort()).toEqual(['HL', 'PL']);
  });

  it('Applicants are listed', async () => {
    const res = await get('/applicants').expect(200);
    const names = res.body.map((a: { fullName: string }) => a.fullName);
    expect(names).toEqual(expect.arrayContaining(['Maria Santos', 'Joel Reyes', 'Teresa Lim', 'Noel Garcia']));
    expect(res.body).toHaveLength(15); // nine PL applicants + six Home loan applicants (committee threshold)
    // Prefill fields only; never sanctions, default, bureau or verified income.
    expect(Object.keys(res.body[0]).sort()).toEqual(
      ['dateOfBirth', 'declaredMonthlyIncomeCentavos', 'employer', 'fullName', 'id', 'monthlyObligationsCentavos', 'yearsAsCustomer'],
    );
  });

  it('Valid application is created', async () => {
    const res = await post(await valid()).expect(201);
    expect(res.body).toMatchObject({
      status: 'APPROVED',
      amount: 15000000,
      tenorMonths: 24,
      purpose: 'Home renovation',
      createdById: SEED.staff.paolo,
      applicant: { fullName: 'Maria Santos' },
      product: { code: 'PL' },
    });
    expect(res.body.reference).toMatch(/^APP-\d{5}$/);
    const { history } = (await get(`/applications/${res.body.id}`).expect(200)).body;
    expect(history[0]).toMatchObject({ action: 'Application submitted', fromStatus: null, toStatus: 'SUBMITTED' });
  });

  const rejected = async (body: unknown, status: number) => {
    const res = await post(body).expect(status);
    expect(res.body.status).toBe(status);
    expect(await applicationCount(ctx.ds)).toBe(0);
    return res.body;
  };

  it('Amount below minimum', async () => {
    const body = await rejected({ ...await valid(), amount: 1999999 }, 422);
    expect(body.errors.join(' ')).toContain('amount must be between 2000000 and 50000000');
  });

  it('Amount above maximum', async () => {
    await rejected({ ...await valid(), amount: 50000001 }, 422);
  });

  it.each([5, 37])('Tenor outside limits (%i)', async (tenorMonths) => {
    const body = await rejected({ ...await valid(), tenorMonths }, 422);
    expect(body.errors.join(' ')).toContain('tenorMonths must be between 6 and 36');
  });

  it.each([150000.5, 'abc', '15000000'])('Fractional or non-numeric amount (%p)', async (amount) => {
    await rejected({ ...await valid(), amount }, 400);
  });

  it.each(['applicantId', 'productId', 'amount', 'tenorMonths', 'purpose'])(
    'Incomplete application (missing %s)',
    async (field) => {
      const body = { ...await valid() } as Record<string, unknown>;
      delete body[field];
      const res = await rejected(body, 400);
      expect(res.errors.join(' ')).toContain(field);
    },
  );

  it('Incomplete application lists every missing field', async () => {
    const res = await rejected({}, 400);
    for (const f of ['applicantId', 'productId', 'amount', 'tenorMonths', 'purpose']) {
      expect(res.errors.join(' ')).toContain(f);
    }
  });

  it.each([
    ['applicantId', '99999999-0000-4000-8000-000000000000'],
    ['productId', '99999999-0000-4000-8000-000000000000'],
  ])('Unknown applicant or product (%s)', async (field, value) => {
    await rejected({ ...await valid(), [field]: value }, 422);
  });

  it('Documents are optional (required document missing)', async () => {
    // Only the Government ID: the payslip the product lists is missing, and the application is still stored.
    const [idDoc] = await uploadRequiredDocs(ctx, officer);
    const res = await post({ ...validApplication(), documentIds: [idDoc] }).expect(201);
    expect(res.body).toMatchObject({ status: 'APPROVED' });
    expect(await applicationCount(ctx.ds)).toBe(1);
    const view = (await get(`/applications/${res.body.id}`).expect(200)).body;
    expect(view.documents).toHaveLength(1);
  });

  it('Data survives refresh (re-fetch and app restart)', async () => {
    const created = (await post(await valid()).expect(201)).body;
    const again = (await get(`/applications/${created.id}`).expect(200)).body.application;
    expect(again).toMatchObject({ status: 'APPROVED', amount: 15000000, tenorMonths: 24 });

    await ctx.app.close();
    ctx = await createTestAppKeepingData();
    officer = await tokenFor(ctx, SEED.staff.paolo);
    const afterRestart = (await get(`/applications/${created.id}`).expect(200)).body.application;
    expect(afterRestart).toMatchObject({ status: 'APPROVED', amount: 15000000, tenorMonths: 24 });
  });

  it('List order and status filter', async () => {
    const first = (await post(await valid()).expect(201)).body;
    const second = (
      await post({ ...await valid(), applicantId: SEED.applicant.joel, amount: 20000000, tenorMonths: 36 }).expect(201)
    ).body;
    expect(first.status).toBe('APPROVED');
    expect(second.status).toBe('REFERRED');
    const all = (await get('/applications').expect(200)).body;
    expect(all.map((a: { id: string }) => a.id)).toEqual([second.id, first.id]);
    const filtered = (await get('/applications?status=REFERRED').expect(200)).body;
    expect(filtered.map((a: { id: string }) => a.id)).toEqual([second.id]);
    for (const status of ['SUBMITTED', 'APPROVED', 'DECLINED']) {
      await get(`/applications?status=${status}`).expect(200);
    }
    await get('/applications?status=NOPE').expect(400);
  });

  it('Unknown application', async () => {
    const res = await get('/applications/99999999-0000-4000-8000-000000000000').expect(404);
    expect(res.body).toMatchObject({ status: 404, title: 'Not Found' });
    await get('/applications/not-a-uuid').expect(404);
  });
});

/** Restart the app without clearing case data. */
async function createTestAppKeepingData(): Promise<TestCtx> {
  const { Test } = await import('@nestjs/testing');
  const request = (await import('supertest')).default;
  const { DataSource } = await import('typeorm');
  const { AppModule } = await import('../src/app.module');
  const { configureApp } = await import('../src/setup');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = configureApp(moduleRef.createNestApplication());
  await app.init();
  return { app, ds: app.get(DataSource), http: () => request(app.getHttpServer()) };
}

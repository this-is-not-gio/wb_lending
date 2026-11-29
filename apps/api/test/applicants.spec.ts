import { createApplicationWithDocs, createTestApp, resetCases, SEED, TestCtx, tokenFor } from './helpers';

describe('applicants (assisted application customer card)', () => {
  let ctx: TestCtx;
  let officer: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const body = { fullName: '  Liza Navarro ', dateOfBirth: '1992-04-18', declaredMonthlyIncome: 8500000, monthlyObligations: 900000 };
  const created: string[] = [];

  beforeAll(async () => {
    ctx = await createTestApp();
    officer = await tokenFor(ctx, SEED.staff.paolo);
  });
  afterAll(async () => {
    await resetCases(ctx.ds);
    if (created.length) await ctx.ds.query('DELETE FROM applicant WHERE id = ANY($1)', [created]);
    await ctx.app.close();
  });

  it('lists existing customers with the prefill fields and nothing sensitive', async () => {
    const res = await ctx.http().get('/applicants').set(auth(officer)).expect(200);
    const maria = res.body.find((a: { id: string }) => a.id === SEED.applicant.maria);
    expect(Object.keys(maria).sort()).toEqual(
      ['dateOfBirth', 'declaredMonthlyIncomeCentavos', 'employer', 'fullName', 'id', 'monthlyObligationsCentavos', 'yearsAsCustomer'],
    );
    expect(typeof maria.declaredMonthlyIncomeCentavos).toBe('number');
  });

  it('every seeded customer has an employer to prefill', async () => {
    const res = await ctx.http().get('/applicants').set(auth(officer)).expect(200);
    const seeded = Object.values(SEED.applicant);
    for (const id of seeded) {
      const a = res.body.find((x: { id: string }) => x.id === id);
      expect(a.employer).toEqual(expect.any(String));
      expect(a.employer.length).toBeGreaterThan(0);
    }
  });

  it('stores the employer when given, and null when omitted or blank', async () => {
    const withEmp = await ctx.http().post('/applicants').set(auth(officer)).send({ ...body, employer: '  Meridian Logistics Inc. ' }).expect(201);
    const without = await ctx.http().post('/applicants').set(auth(officer)).send({ ...body, employer: '   ' }).expect(201);
    created.push(withEmp.body.id, without.body.id);
    expect(withEmp.body.employer).toBe('Meridian Logistics Inc.');
    expect(without.body.employer).toBeNull();
  });

  it('a loan officer registers a new customer and can then apply for them', async () => {
    const res = await ctx.http().post('/applicants').set(auth(officer)).send(body).expect(201);
    created.push(res.body.id);
    expect(res.body).toMatchObject({
      fullName: 'Liza Navarro',
      dateOfBirth: '1992-04-18',
      declaredMonthlyIncomeCentavos: 8500000,
      monthlyObligationsCentavos: 900000,
      yearsAsCustomer: 0,
    });
    const [row] = await ctx.ds.query('SELECT bureau_file, sanctions_match, existing_default, verified_monthly_income_centavos FROM applicant WHERE id = $1', [res.body.id]);
    expect(row).toMatchObject({ bureau_file: 'NONE', sanctions_match: false, existing_default: false });
    expect(Number(row.verified_monthly_income_centavos)).toBe(8500000);

    const app = await createApplicationWithDocs(ctx, officer, { applicantId: res.body.id });
    expect(app.body.applicantId ?? app.body.applicant?.id).toBe(res.body.id);
  });

  it.each([
    ['blank name', { fullName: '   ' }],
    ['missing date of birth', { dateOfBirth: undefined }],
    ['malformed date of birth', { dateOfBirth: 'yesterday' }],
    ['future date of birth', { dateOfBirth: '2999-01-01' }],
    ['fractional income', { declaredMonthlyIncome: 100.5 }],
    ['negative obligations', { monthlyObligations: -1 }],
  ])('%s → 400', async (_n, patch) => {
    await ctx.http().post('/applicants').set(auth(officer)).send({ ...body, ...patch }).expect(400);
  });

  it.each([
    ['approver', SEED.staff.rina],
    ['loan ops', SEED.staff.marco],
    ['ops supervisor', SEED.staff.ella],
  ])('%s cannot register a customer → 403', async (_n, id) => {
    const t = await tokenFor(ctx, id);
    await ctx.http().post('/applicants').set(auth(t)).send(body).expect(403);
  });

  it('requires a token → 401', async () => {
    await ctx.http().post('/applicants').send(body).expect(401);
  });
});

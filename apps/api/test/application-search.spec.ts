import { createTestApp, resetCases, SEED, TestCtx, tokenFor, validApplication } from './helpers';

describe('staff-header: application search (GET /applications?q=)', () => {
  let ctx: TestCtx;
  let officer: string;
  const get = (path: string) => ctx.http().get(path).set('Authorization', `Bearer ${officer}`);
  const create = async (applicantId: string) =>
    (
      await ctx
        .http()
        .post('/applications')
        .set('Authorization', `Bearer ${officer}`)
        .send({ ...validApplication(), applicantId })
        .expect(201)
    ).body;

  beforeAll(async () => {
    ctx = await createTestApp();
    officer = await tokenFor(ctx, SEED.staff.paolo);
  });
  beforeEach(() => resetCases(ctx.ds));
  afterAll(() => ctx.app.close());

  it('Filter by q', async () => {
    const maria = await create(SEED.applicant.maria);
    await create(SEED.applicant.joel);
    const body = (await get('/applications?q=santos').expect(200)).body;
    expect(body.map((a: { id: string }) => a.id)).toEqual([maria.id]);
    expect((await get('/applications?q=MARI').expect(200)).body).toHaveLength(1);
  });

  it('Filter by reference', async () => {
    const maria = await create(SEED.applicant.maria);
    await create(SEED.applicant.joel);
    const suffix = maria.reference.slice(-3);
    const body = (await get(`/applications?q=${encodeURIComponent(maria.reference)}`).expect(200)).body;
    expect(body.map((a: { id: string }) => a.id)).toEqual([maria.id]);
    expect((await get(`/applications?q=${suffix}`).expect(200)).body.length).toBeGreaterThanOrEqual(1);
  });

  it('Wildcards are literal', async () => {
    await create(SEED.applicant.maria);
    for (const q of ['%25', '_', '%5C', "'"]) {
      expect((await get(`/applications?q=${q}`).expect(200)).body).toEqual([]);
    }
    // "_" must not behave as single-char wildcard: "Mari_ Santos" does not match "Maria Santos".
    expect((await get('/applications?q=Mari_%20Santos').expect(200)).body).toEqual([]);
  });

  it('Result cap', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) ids.push((await create(SEED.applicant.maria)).id);
    const body = (await get('/applications?q=maria&limit=3').expect(200)).body;
    expect(body.map((a: { id: string }) => a.id)).toEqual(ids.slice().reverse().slice(0, 3));
    expect((await get('/applications?q=maria').expect(200)).body).toHaveLength(4);
    await get('/applications?limit=0').expect(400);
    await get('/applications?limit=51').expect(400);
    await get('/applications?limit=abc').expect(400);
  });

  it('Whitespace is trimmed; blank q is rejected', async () => {
    await create(SEED.applicant.maria);
    expect((await get('/applications?q=%20santos%20').expect(200)).body).toHaveLength(1);
    await get('/applications?q=%20%20').expect(400);
  });

  it('Unauthenticated search', async () => {
    const res = await ctx.http().get('/applications?q=maria').expect(401);
    expect(res.body).toMatchObject({ status: 401 });
    expect(res.headers['content-type']).toContain('application/problem+json');
  });

  it('Overlong query', async () => {
    const res = await get(`/applications?q=${'a'.repeat(101)}`).expect(400);
    expect(res.body).toMatchObject({ status: 400 });
    expect(res.headers['content-type']).toContain('application/problem+json');
    await get(`/applications?q=${'a'.repeat(100)}`).expect(200);
  });
});

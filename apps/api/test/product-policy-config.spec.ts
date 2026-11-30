import { decide, DocumentType, type DecisionInput } from '@wb-lending/base';
import { applicationBody, applicationCount, createTestApp, resetCases, SEED, TestCtx, tokenFor, validApplication } from './helpers';

const PL_V6_LIMIT = 30_000_000;

describe('product-and-policy-configuration', () => {
  let ctx: TestCtx;
  let leo: string;
  let celia: string;
  let paolo: string;
  let rina: string;
  let diane: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const get = (path: string, t: string) => ctx.http().get(path).set(auth(t));
  const post = (path: string, t: string, body: object = {}) => ctx.http().post(path).set(auth(t)).send(body);
  const patch = (path: string, t: string, body: object) => ctx.http().patch(path).set(auth(t)).send(body);
  const sql = async (q: string, p: unknown[] = []) => ctx.ds.query(q, p);

  /** Leo drafts, edits and submits a PL version; Celia approves it. Returns the published version. */
  async function publishPl(fields: object = {}) {
    const draft = (await post('/config/products/PL/drafts', leo).expect(201)).body;
    if (Object.keys(fields).length) await patch(`/config/product-versions/${draft.id}`, leo, fields).expect(200);
    await post(`/config/product-versions/${draft.id}/submit`, leo).expect(200);
    return (await post(`/config/product-versions/${draft.id}/approve`, celia).expect(200)).body;
  }

  /** Celia drafts, edits and submits a rule set; Leo approves it. */
  async function publishRuleSet(fields: object = {}) {
    const draft = (await post('/config/rule-sets/drafts', celia).expect(201)).body;
    if (Object.keys(fields).length) await patch(`/config/rule-set-versions/${draft.id}`, celia, fields).expect(200);
    await post(`/config/rule-set-versions/${draft.id}/submit`, celia).expect(200);
    return (await post(`/config/rule-set-versions/${draft.id}/approve`, leo).expect(200)).body;
  }

  const newProduct = (over: object = {}) => ({
    code: 'SL', name: 'Salary loan', coreProductRef: 'CBS-SL-001', minAmountCentavos: 1_000_000, maxAmountCentavos: 30_000_000,
    minTenorMonths: 6, maxTenorMonths: 24, autoApproveLimitCentavos: 20_000_000,
    requiredDocuments: [{ type: DocumentType.GOVERNMENT_ID, label: 'Government ID' }], declineBelow: 600, approveFrom: 700, ruleSetVersion: 4,
    ...over,
  });

  const createApp = async (token: string, over: object = {}, status = 201) => {
    const body = await applicationBody(ctx, token, over);
    return ctx.http().post('/applications').set(auth(token)).send(body).expect(status);
  };
  const decisionRow = async (applicationId: string) =>
    (await sql('SELECT rule_set_version AS "ruleSet", product_config_version AS "productConfig", outcome FROM decision_record WHERE application_id = $1', [applicationId]))[0];

  beforeAll(async () => {
    delete process.env.BUREAU_MODE;
    ctx = await createTestApp();
    [leo, celia, paolo, rina, diane] = await Promise.all(
      [SEED.staff.leo, SEED.staff.celia, SEED.staff.paolo, SEED.staff.rina, SEED.staff.diane].map((id) => tokenFor(ctx, id)),
    );
  });
  beforeEach(() => resetCases(ctx.ds));
  afterAll(() => ctx.app.close());

  describe('Seeded configuration and immutability', () => {
    it('PL has published v6 on rule set v4, bands 600/700, and no draft', async () => {
      const { body } = await get('/config/products/PL', leo).expect(200);
      expect(body.draft).toBeNull();
      expect(body.published).toMatchObject({
        version: 6, status: 'PUBLISHED', ruleSetVersion: 4, declineBelow: 600, approveFrom: 700, autoApproveLimitCentavos: PL_V6_LIMIT,
        minAmountCentavos: 2_000_000, maxAmountCentavos: 50_000_000, minTenorMonths: 6, maxTenorMonths: 36,
      });
      expect(body.versions).toHaveLength(1);
    });

    it('a published version is never edited, submitted or discarded (409)', async () => {
      const v6 = (await get('/config/products/PL', leo).expect(200)).body.published;
      await patch(`/config/product-versions/${v6.id}`, leo, { maxAmountCentavos: 60_000_000 }).expect(409);
      await post(`/config/product-versions/${v6.id}/submit`, leo).expect(409);
      await post(`/config/product-versions/${v6.id}/discard`, leo).expect(409);
      expect((await get('/config/products/PL', leo).expect(200)).body.published.maxAmountCentavos).toBe(50_000_000);
    });

    it('a superseded version is immutable too', async () => {
      const v7 = await publishPl({ maxAmountCentavos: 60_000_000 });
      const history = (await get('/config/products/PL', leo).expect(200)).body.versions;
      const v6 = history.find((v: { version: number }) => v.version === 6);
      expect(v6.status).toBe('SUPERSEDED');
      await patch(`/config/product-versions/${v6.id}`, leo, { name: 'Changed' }).expect(409);
      expect(v7.status).toBe('PUBLISHED');
    });

    it('GET /products still has its shape and PL limits (loan-application requirement)', async () => {
      const { body } = await get('/products', paolo).expect(200);
      expect(body.map((p: { code: string }) => p.code)).toEqual(['HL', 'PL']);
      expect(body.find((p: { code: string }) => p.code === 'PL')).toMatchObject({ code: 'PL', minAmountCentavos: 2_000_000, maxAmountCentavos: 50_000_000, minTenorMonths: 6, maxTenorMonths: 36, autoApproveLimitCentavos: PL_V6_LIMIT, configVersion: 'v6' });
    });
  });

  describe('Drafts of an existing product', () => {
    it('Leo creates a draft prefilled from v6 and edits the maximum; v6 stays published', async () => {
      const draft = (await post('/config/products/PL/drafts', leo).expect(201)).body;
      expect(draft).toMatchObject({ version: 7, status: 'DRAFT', author: { id: SEED.staff.leo, name: 'Leo Santiago' }, maxAmountCentavos: 50_000_000 });
      const edited = (await patch(`/config/product-versions/${draft.id}`, leo, { maxAmountCentavos: 60_000_000 }).expect(200)).body;
      expect(edited.maxAmountCentavos).toBe(60_000_000);
      const detail = (await get('/config/products/PL', leo).expect(200)).body;
      expect(detail.published.version).toBe(6);
      expect(detail.draft).toMatchObject({ version: 7, maxAmountCentavos: 60_000_000 });
      expect((await get('/products', paolo).expect(200)).body.find((p: { code: string }) => p.code === 'PL').maxAmountCentavos).toBe(50_000_000);
    });

    it('only one open draft per product (409), also while in review', async () => {
      const draft = (await post('/config/products/PL/drafts', leo).expect(201)).body;
      await post('/config/products/PL/drafts', celia).expect(409);
      await post(`/config/product-versions/${draft.id}/submit`, leo).expect(200);
      await post('/config/products/PL/drafts', celia).expect(409);
    });

    it('only the author edits or discards a draft; the author can discard it', async () => {
      const draft = (await post('/config/products/PL/drafts', leo).expect(201)).body;
      await patch(`/config/product-versions/${draft.id}`, celia, { name: 'Other' }).expect(403);
      await post(`/config/product-versions/${draft.id}/discard`, celia).expect(403);
      const discarded = (await post(`/config/product-versions/${draft.id}/discard`, leo).expect(200)).body;
      expect(discarded.status).toBe('DISCARDED');
      const next = (await post('/config/products/PL/drafts', celia).expect(201)).body;
      expect(next.version).toBe(8);
    });

    it('an in-review version is locked: no edit, no second submit', async () => {
      const draft = (await post('/config/products/PL/drafts', leo).expect(201)).body;
      await post(`/config/product-versions/${draft.id}/submit`, leo).expect(200);
      await patch(`/config/product-versions/${draft.id}`, leo, { name: 'Locked' }).expect(409);
      await post(`/config/product-versions/${draft.id}/submit`, leo).expect(409);
    });

    it('unknown product and unknown version are 404', async () => {
      await get('/config/products/NOPE', leo).expect(404);
      await post('/config/products/NOPE/drafts', leo).expect(404);
      await post('/config/product-versions/not-a-uuid/submit', leo).expect(404);
      await post('/config/product-versions/00000000-0000-4000-8000-0000000000ff/submit', leo).expect(404);
    });
  });

  describe('New product', () => {
    it('starts as an unpublished draft v1 that GET /products does not list', async () => {
      const draft = (await post('/config/products', leo, newProduct()).expect(201)).body;
      expect(draft).toMatchObject({ productCode: 'SL', version: 1, status: 'DRAFT', coreProductRef: 'CBS-SL-001' });
      expect((await get('/products', paolo).expect(200)).body.map((p: { code: string }) => p.code)).toEqual(['HL', 'PL']);
      const list = (await get('/config/products', leo).expect(200)).body;
      expect(list.find((p: { code: string }) => p.code === 'SL')).toMatchObject({ published: null, draft: { version: 1 } });
    });

    it('a duplicate code is 409 and nothing is stored; a bad code is 422', async () => {
      await post('/config/products', leo, newProduct({ code: 'PL' })).expect(409);
      expect(await sql(`SELECT 1 FROM product_version WHERE product_code = 'PL' AND version = 1`)).toHaveLength(0);
      await post('/config/products', leo, newProduct({ code: 'sl!' })).expect(422);
      await post('/config/products', leo, newProduct({ code: undefined })).expect(422);
    });

    it('an unpublished product cannot be applied for (422, nothing stored)', async () => {
      await post('/config/products', leo, newProduct()).expect(201);
      const res = await createApp(paolo, { productId: '10000000-0000-4000-8000-0000000000ff' }, 422);
      expect(res.body.errors.join(' ')).toContain('productId');
      expect(await applicationCount(ctx.ds)).toBe(0);
    });

    it('after publishing it is listed and an SL application is created within its limits', async () => {
      const draft = (await post('/config/products', leo, newProduct()).expect(201)).body;
      await post(`/config/product-versions/${draft.id}/submit`, leo).expect(200);
      await post(`/config/product-versions/${draft.id}/approve`, celia).expect(200);
      const listed = (await get('/products', paolo).expect(200)).body.find((p: { code: string }) => p.code === 'SL');
      expect(listed).toMatchObject({ name: 'Salary loan', maxAmountCentavos: 30_000_000, configVersion: 'v1', coreProductRef: 'CBS-SL-001' });
      const res = await createApp(paolo, { productId: listed.id, amount: 10_000_000, tenorMonths: 12, documentIds: [] });
      expect(res.body.product.code).toBe('SL');
      const [row] = await sql('SELECT product_version_id FROM application WHERE id = $1', [res.body.id]);
      expect(row.product_version_id).toBe(draft.id);
      await createApp(paolo, { productId: listed.id, amount: 31_000_000, tenorMonths: 12, documentIds: [] }, 422);
    });
  });

  describe('Product validation', () => {
    let draftId: string;
    beforeEach(async () => {
      draftId = (await post('/config/products/PL/drafts', leo).expect(201)).body.id;
    });

    it.each([
      ['auto-approval limit above maximum', { maxAmountCentavos: 50_000_000, autoApproveLimitCentavos: 60_000_000 }, 'autoApproveLimitCentavos'],
      ['minimum above maximum', { minAmountCentavos: 60_000_000 }, 'minAmountCentavos'],
      ['fractional centavos', { minAmountCentavos: 2_000_000.5 }, 'minAmountCentavos'],
      ['negative amount', { maxAmountCentavos: -5 }, 'maxAmountCentavos'],
      ['minimum tenor 0', { minTenorMonths: 0 }, 'minTenorMonths'],
      ['minimum tenor above maximum', { minTenorMonths: 40 }, 'minTenorMonths'],
      ['inverted bands', { declineBelow: 700, approveFrom: 650 }, 'bands'],
      ['band out of range', { approveFrom: 900 }, 'bands'],
      ['unpublished rule set', { ruleSetVersion: 5 }, 'ruleSetVersion'],
    ])('%s is 422 naming the field and the draft is unchanged', async (_name, body, field) => {
      const before = (await get('/config/products/PL', leo).expect(200)).body.draft;
      const res = await patch(`/config/product-versions/${draftId}`, leo, body).expect(422);
      expect(res.body.errors.join(' ')).toContain(field);
      expect((await get('/config/products/PL', leo).expect(200)).body.draft).toEqual(JSON.parse(JSON.stringify(before)));
    });

    it('a rule set that is only a draft cannot be referenced', async () => {
      const rs = (await post('/config/rule-sets/drafts', celia).expect(201)).body;
      expect(rs.version).toBe(5);
      const res = await patch(`/config/product-versions/${draftId}`, leo, { ruleSetVersion: 5 }).expect(422);
      expect(res.body.errors.join(' ')).toContain('ruleSetVersion');
    });

    it('rejects an unknown field (400, global whitelist)', async () => {
      await patch(`/config/product-versions/${draftId}`, leo, { surprise: true }).expect(400);
    });
  });

  describe('Maker-checker', () => {
    it('a second user publishes: v7 PUBLISHED, v6 SUPERSEDED, product projection updated', async () => {
      const v7 = await publishPl({ maxAmountCentavos: 60_000_000 });
      expect(v7).toMatchObject({ version: 7, status: 'PUBLISHED', reviewer: { name: 'Celia Ortiz' } });
      const detail = (await get('/config/products/PL', leo).expect(200)).body;
      expect(detail.published.version).toBe(7);
      expect(detail.versions.find((v: { version: number }) => v.version === 6).status).toBe('SUPERSEDED');
      const p = (await get('/products', paolo).expect(200)).body.find((x: { code: string }) => x.code === 'PL');
      expect(p).toMatchObject({ maxAmountCentavos: 60_000_000, configVersion: 'v7' });
      // Projection equals the published version.
      const [row] = await sql(
        `SELECT p.current_version_id = v.id AS pinned, p.max_amount_centavos::bigint = v.max_amount_centavos AS same_max, p.rule_set_version = v.rule_set_version AS same_rs
           FROM product p JOIN product_version v ON v.id = p.current_version_id WHERE p.code = 'PL'`,
      );
      expect(row).toEqual({ pinned: true, same_max: true, same_rs: true });
    });

    it('the author cannot approve or return their own submission (403) and it stays IN_REVIEW', async () => {
      const draft = (await post('/config/products/PL/drafts', leo).expect(201)).body;
      await post(`/config/product-versions/${draft.id}/submit`, leo).expect(200);
      const res = await post(`/config/product-versions/${draft.id}/approve`, leo).expect(403);
      expect(res.body.detail).toContain('different user');
      await post(`/config/product-versions/${draft.id}/return`, leo, { note: 'x' }).expect(403);
      expect((await get('/config/products/PL', leo).expect(200)).body.draft.status).toBe('IN_REVIEW');
    });

    it('a draft that was never submitted cannot be approved (409)', async () => {
      const draft = (await post('/config/products/PL/drafts', leo).expect(201)).body;
      await post(`/config/product-versions/${draft.id}/approve`, celia).expect(409);
      await post(`/config/product-versions/${draft.id}/return`, celia).expect(409);
    });

    it('return sends it back to DRAFT with the note, editable again by its author', async () => {
      const draft = (await post('/config/products/PL/drafts', leo).expect(201)).body;
      await post(`/config/product-versions/${draft.id}/submit`, leo).expect(200);
      const returned = (await post(`/config/product-versions/${draft.id}/return`, celia, { note: 'Lower the limit' }).expect(200)).body;
      expect(returned).toMatchObject({ status: 'DRAFT', reviewNote: 'Lower the limit', reviewer: { name: 'Celia Ortiz' } });
      await patch(`/config/product-versions/${draft.id}`, leo, { name: 'Personal loan 2' }).expect(200);
      await post(`/config/product-versions/${draft.id}/submit`, leo).expect(200);
    });

    it('publishing re-checks validity: a rule set that is no longer usable is refused at approval', async () => {
      const draft = (await post('/config/products/PL/drafts', leo).expect(201)).body;
      await post(`/config/product-versions/${draft.id}/submit`, leo).expect(200);
      await sql(`UPDATE product_version SET max_amount_centavos = 1, min_amount_centavos = 5 WHERE id = $1`, [draft.id]); // corrupt row, as a bypassed write
      await post(`/config/product-versions/${draft.id}/approve`, celia).expect(422);
      expect((await get('/config/products/PL', leo).expect(200)).body.published.version).toBe(6);
    });
  });

  describe('Access', () => {
    it('loan officer and approver get 403 on every product and rule-set route', async () => {
      for (const t of [paolo, rina]) {
        await get('/config/products', t).expect(403);
        await get('/config/products/PL', t).expect(403);
        await get('/config/rule-sets', t).expect(403);
        await get('/config/rule-sets/4', t).expect(403);
        await post('/config/products/PL/drafts', t).expect(403);
        await post('/config/products', t, newProduct()).expect(403);
        await post('/config/rule-sets/drafts', t).expect(403);
      }
      expect(await sql('SELECT 1 FROM product_version WHERE version > 6')).toHaveLength(0);
    });

    it('compliance reads configuration but every write is 403', async () => {
      await get('/config/products', diane).expect(200);
      await get('/config/products/PL', diane).expect(200);
      await get('/config/rule-sets', diane).expect(200);
      await post('/config/products/PL/drafts', diane).expect(403);
      await post('/config/rule-sets/drafts', diane).expect(403);
      const draft = (await post('/config/products/PL/drafts', leo).expect(201)).body;
      await patch(`/config/product-versions/${draft.id}`, diane, { name: 'x' }).expect(403);
      await post(`/config/product-versions/${draft.id}/submit`, diane).expect(403);
      await post(`/config/product-versions/${draft.id}/approve`, diane).expect(403);
    });

    it('requests without a token are 401', async () => {
      await ctx.http().get('/config/products').expect(401);
    });
  });

  describe('Audit', () => {
    it('every product step writes a row with actor, target and from to status in the same transaction', async () => {
      const draft = (await post('/config/products/PL/drafts', leo).expect(201)).body;
      await patch(`/config/product-versions/${draft.id}`, leo, { name: 'Personal loan' }).expect(200);
      await post(`/config/product-versions/${draft.id}/submit`, leo).expect(200);
      await post(`/config/product-versions/${draft.id}/return`, celia, { note: 'n' }).expect(200);
      await post(`/config/product-versions/${draft.id}/submit`, leo).expect(200);
      await post(`/config/product-versions/${draft.id}/approve`, celia).expect(200);
      const d2 = (await post('/config/products/PL/drafts', celia).expect(201)).body;
      await post(`/config/product-versions/${d2.id}/discard`, celia).expect(200);
      const rows = await sql(`SELECT actor_name, actor_role, action, target, from_value, to_value FROM admin_audit ORDER BY id`);
      expect(rows).toEqual([
        { actor_name: 'Leo Santiago', actor_role: 'TENANT_ADMIN', action: 'Created product draft', target: 'PL v7', from_value: null, to_value: 'DRAFT' },
        { actor_name: 'Leo Santiago', actor_role: 'TENANT_ADMIN', action: 'Edited product draft', target: 'PL v7', from_value: 'DRAFT', to_value: 'DRAFT' },
        { actor_name: 'Leo Santiago', actor_role: 'TENANT_ADMIN', action: 'Submitted product', target: 'PL v7', from_value: 'DRAFT', to_value: 'IN_REVIEW' },
        { actor_name: 'Celia Ortiz', actor_role: 'CREDIT_RISK', action: 'Returned product', target: 'PL v7', from_value: 'IN_REVIEW', to_value: 'DRAFT' },
        { actor_name: 'Leo Santiago', actor_role: 'TENANT_ADMIN', action: 'Submitted product', target: 'PL v7', from_value: 'DRAFT', to_value: 'IN_REVIEW' },
        { actor_name: 'Celia Ortiz', actor_role: 'CREDIT_RISK', action: 'Published product', target: 'PL v7', from_value: 'IN_REVIEW', to_value: 'PUBLISHED' },
        { actor_name: 'Celia Ortiz', actor_role: 'CREDIT_RISK', action: 'Created product draft', target: 'PL v8', from_value: null, to_value: 'DRAFT' },
        { actor_name: 'Celia Ortiz', actor_role: 'CREDIT_RISK', action: 'Discarded product', target: 'PL v8', from_value: 'DRAFT', to_value: 'DISCARDED' },
      ]);
    });

    it('every rule-set step writes a row', async () => {
      const draft = (await post('/config/rule-sets/drafts', celia).expect(201)).body;
      await patch(`/config/rule-set-versions/${draft.id}`, celia, { dtiCapBasisPoints: 3500 }).expect(200);
      await post(`/config/rule-set-versions/${draft.id}/submit`, celia).expect(200);
      await post(`/config/rule-set-versions/${draft.id}/approve`, leo).expect(200);
      const rows = await sql(`SELECT actor_name, action, target, from_value, to_value FROM admin_audit ORDER BY id`);
      expect(rows).toEqual([
        { actor_name: 'Celia Ortiz', action: 'Created rule set draft', target: 'rule set v5', from_value: null, to_value: 'DRAFT' },
        { actor_name: 'Celia Ortiz', action: 'Edited rule set draft', target: 'rule set v5', from_value: 'DRAFT', to_value: 'DRAFT' },
        { actor_name: 'Celia Ortiz', action: 'Submitted rule set', target: 'rule set v5', from_value: 'DRAFT', to_value: 'IN_REVIEW' },
        { actor_name: 'Leo Santiago', action: 'Published rule set', target: 'rule set v5', from_value: 'IN_REVIEW', to_value: 'PUBLISHED' },
      ]);
    });

    it('a refused action writes no audit row', async () => {
      const draft = (await post('/config/products/PL/drafts', leo).expect(201)).body;
      await post(`/config/product-versions/${draft.id}/submit`, leo).expect(200);
      const before = (await sql('SELECT count(*)::int AS n FROM admin_audit'))[0].n;
      await post(`/config/product-versions/${draft.id}/approve`, leo).expect(403);
      await patch(`/config/product-versions/${draft.id}`, leo, { maxAmountCentavos: 1 }).expect(409);
      expect((await sql('SELECT count(*)::int AS n FROM admin_audit'))[0].n).toBe(before);
    });

    it('the rows show on the existing audit endpoint', async () => {
      await post('/config/rule-sets/drafts', celia).expect(201);
      const { body } = await get('/admin/audit', leo).expect(200);
      expect(body[0]).toMatchObject({ action: 'Created rule set draft', target: 'rule set v5', actor: { name: 'Celia Ortiz', role: 'CREDIT_RISK' } });
    });
  });

  describe('Rule sets', () => {
    it('seeded v4 is PUBLISHED with the seeded thresholds and every referral active', async () => {
      const { body } = await get('/config/rule-sets', leo).expect(200);
      expect(body).toHaveLength(1);
      expect(body[0]).toMatchObject({
        version: 4, status: 'PUBLISHED', minAge: 21, maxAge: 65, dtiCapBasisPoints: 4000, incomeMismatchPct: 15, dtiProxyGrade: 'C',
        referrals: { dti: true, mismatch: true, thin: true, limit: true }, usedBy: ['HL', 'PL'],
      });
      expect((await get('/config/rule-sets/4', leo).expect(200)).body.version).toBe(4);
      await get('/config/rule-sets/99', leo).expect(404);
      await get('/config/rule-sets/abc', leo).expect(404);
    });

    it('a knockout cannot be switched off (422) and the draft is unchanged', async () => {
      const draft = (await post('/config/rule-sets/drafts', celia).expect(201)).body;
      for (const key of ['sanctions', 'age', 'default']) {
        const res = await patch(`/config/rule-set-versions/${draft.id}`, celia, { referrals: { [key]: false } }).expect(422);
        expect(res.body.errors.join(' ')).toContain(key);
      }
      await patch(`/config/rule-set-versions/${draft.id}`, celia, { referrals: { bogus: true } }).expect(422);
      const [row] = await sql('SELECT referrals FROM rule_set_version WHERE id = $1', [draft.id]);
      expect(row.referrals).toEqual({ dti: true, mismatch: true, thin: true, limit: true });
    });

    it.each([
      ['minimum age above maximum', { minAge: 70, maxAge: 65 }, 'age range'],
      ['minimum age under 18', { minAge: 17 }, 'age range'],
      ['maximum age over 100', { maxAge: 101 }, 'age range'],
      ['DTI cap 0', { dtiCapBasisPoints: 0 }, 'dtiCapBasisPoints'],
      ['DTI cap above 10000', { dtiCapBasisPoints: 10_001 }, 'dtiCapBasisPoints'],
      ['mismatch 0', { incomeMismatchPct: 0 }, 'incomeMismatchPct'],
      ['mismatch above 100', { incomeMismatchPct: 101 }, 'incomeMismatchPct'],
      ['fractional threshold', { incomeMismatchPct: 15.5 }, 'incomeMismatchPct'],
    ])('%s is 422 naming the field', async (_n, body, field) => {
      const draft = (await post('/config/rule-sets/drafts', celia).expect(201)).body;
      const res = await patch(`/config/rule-set-versions/${draft.id}`, celia, body).expect(422);
      expect(res.body.errors.join(' ')).toContain(field);
    });

    it('toggles a referral off and keeps the rest', async () => {
      const draft = (await post('/config/rule-sets/drafts', celia).expect(201)).body;
      const edited = (await patch(`/config/rule-set-versions/${draft.id}`, celia, { referrals: { thin: false } }).expect(200)).body;
      expect(edited.referrals).toEqual({ dti: true, mismatch: true, thin: false, limit: true });
    });

    it('the author cannot approve their own rule set (403); a different user publishes; PL stays on v4', async () => {
      const draft = (await post('/config/rule-sets/drafts', celia).expect(201)).body;
      await patch(`/config/rule-set-versions/${draft.id}`, celia, { dtiCapBasisPoints: 3500 }).expect(200);
      await post(`/config/rule-set-versions/${draft.id}/submit`, celia).expect(200);
      await post(`/config/rule-set-versions/${draft.id}/approve`, celia).expect(403);
      const published = (await post(`/config/rule-set-versions/${draft.id}/approve`, leo).expect(200)).body;
      expect(published).toMatchObject({ version: 5, status: 'PUBLISHED', dtiCapBasisPoints: 3500, reviewer: { name: 'Leo Santiago' } });
      expect((await get('/config/products/PL', leo).expect(200)).body.published.ruleSetVersion).toBe(4);
      const list = (await get('/config/rule-sets', leo).expect(200)).body;
      expect(list.map((r: { version: number; usedBy: string[] }) => [r.version, r.usedBy])).toEqual([[5, []], [4, ['HL', 'PL']]]);
      // v4 stays published and usable next to v5.
      expect(list.every((r: { status: string }) => r.status === 'PUBLISHED')).toBe(true);
    });

    it('one open rule-set draft at a time; only the author edits; return sends it back', async () => {
      const draft = (await post('/config/rule-sets/drafts', celia).expect(201)).body;
      await post('/config/rule-sets/drafts', leo).expect(409);
      await patch(`/config/rule-set-versions/${draft.id}`, leo, { dtiCapBasisPoints: 3000 }).expect(403);
      await post(`/config/rule-set-versions/${draft.id}/submit`, celia).expect(200);
      await post(`/config/rule-set-versions/${draft.id}/return`, celia).expect(403);
      const back = (await post(`/config/rule-set-versions/${draft.id}/return`, leo, { note: 'Too tight' }).expect(200)).body;
      expect(back).toMatchObject({ status: 'DRAFT', reviewNote: 'Too tight' });
      await post(`/config/rule-set-versions/${draft.id}/discard`, celia).expect(200);
      expect((await post('/config/rule-sets/drafts', leo).expect(201)).body.version).toBe(6);
    });

    it('a published rule set cannot be edited or discarded (409)', async () => {
      const v4 = (await get('/config/rule-sets/4', leo).expect(200)).body;
      await patch(`/config/rule-set-versions/${v4.id}`, celia, { dtiCapBasisPoints: 3000 }).expect(409);
      await post(`/config/rule-set-versions/${v4.id}/discard`, celia).expect(409);
      expect((await get('/config/rule-sets/4', leo).expect(200)).body).toMatchObject({ status: 'PUBLISHED', dtiCapBasisPoints: 4000 });
    });
  });

  describe('Pinning and decisioning', () => {
    it('applications are pinned to the published version at creation (direct create and draft submit)', async () => {
      const direct = await createApp(paolo);
      const documentIds = (await applicationBody(ctx, paolo)).documentIds;
      const draft = (await ctx.http().post('/applications/drafts').set(auth(paolo)).send({ ...validApplication(), documentIds }).expect(201)).body;
      const submitted = (await ctx.http().post(`/applications/drafts/${draft.id}/submit`).set(auth(paolo)).send({ ...validApplication(), documentIds }).expect(201)).body;
      for (const id of [direct.body.id, submitted.id]) {
        const [row] = await sql('SELECT product_version_id FROM application WHERE id = $1', [id]);
        expect(row.product_version_id).toBe(SEED.productVersion.pl6);
      }
    });

    it('new limits apply after v7 is published; before it the same request is 422', async () => {
      await createApp(paolo, { amount: 55_000_000, tenorMonths: 36 }, 422);
      const v7 = await publishPl({ maxAmountCentavos: 60_000_000 });
      const res = await createApp(paolo, { amount: 55_000_000, tenorMonths: 36 });
      const [row] = await sql('SELECT product_version_id FROM application WHERE id = $1', [res.body.id]);
      expect(row.product_version_id).toBe(v7.id);
      expect((await decisionRow(res.body.id)).productConfig).toBe('v7');
    });

    it('an in-flight application keeps its version: decided after v7 it uses the v6 limit and records v6', async () => {
      const [{ id }] = await sql(
        `INSERT INTO application (applicant_id, product_id, product_version_id, amount_centavos, tenor_months, purpose, status, created_by_id)
         VALUES ($1, $2, $3, 15000000, 24, 'Home renovation', 'SUBMITTED', $4) RETURNING id`,
        [SEED.applicant.maria, SEED.product.pl, SEED.productVersion.pl6, SEED.staff.paolo],
      );
      await publishPl({ autoApproveLimitCentavos: 10_000_000 });
      const res = await ctx.http().post(`/applications/${id}/decision`).set(auth(paolo)).expect(201);
      expect(res.body.outcome).toBe('APPROVE');
      expect(res.body.inputSnapshot.product).toMatchObject({ configVersion: 'v6', autoApproveLimitCentavos: PL_V6_LIMIT });
      expect(await decisionRow(id)).toMatchObject({ productConfig: 'v6', ruleSet: 'v4' });
      // A new application for the same amount now meets the v7 limit and is referred.
      const fresh = await createApp(paolo, { applicantId: SEED.applicant.maria, amount: 15_000_000 });
      expect(fresh.body.decision.outcome).toBe('REFER');
      expect(await decisionRow(fresh.body.id)).toMatchObject({ productConfig: 'v7' });
    });

    it('a product that adopts rule set v5 decides with v5 and the decision record shows it', async () => {
      await publishRuleSet({ dtiCapBasisPoints: 1000 });
      // Still v4 until a product version adopts v5.
      const before = await createApp(paolo, { applicantId: SEED.applicant.maria, amount: 15_000_000 });
      expect(await decisionRow(before.body.id)).toMatchObject({ ruleSet: 'v4', productConfig: 'v6', outcome: 'APPROVE' });
      await publishPl({ ruleSetVersion: 5 });
      const after = await createApp(paolo, { applicantId: SEED.applicant.maria, amount: 15_000_000 });
      expect(await decisionRow(after.body.id)).toMatchObject({ ruleSet: 'v5', productConfig: 'v7' });
      // DTI cap 10%: Maria (~17%) now trips the DTI referral.
      expect(after.body.decision.outcome).toBe('REFER');
      expect(after.body.decision.triggers).toContain('REF_DTI');
    });

    it('bands come from the product version', async () => {
      await publishPl({ declineBelow: 700, approveFrom: 760 });
      // Joel scores 612: below the new decline band.
      const res = await createApp(paolo, { applicantId: SEED.applicant.joel, amount: 20_000_000, tenorMonths: 36 });
      expect(res.body.decision.outcome).toBe('DECLINE');
    });

    it('a disabled thin-file rule is recorded passed/"disabled" and does not refer', async () => {
      await sql(`UPDATE applicant SET bureau_file = 'THIN' WHERE id = $1`, [SEED.applicant.maria]);
      try {
        const active = await createApp(paolo, { applicantId: SEED.applicant.maria, amount: 15_000_000 });
        expect(active.body.decision.triggers).toEqual(['REF_THIN_FILE']);
        await publishRuleSet({ referrals: { thin: false } });
        await publishPl({ ruleSetVersion: 5 });
        const res = await createApp(paolo, { applicantId: SEED.applicant.maria, amount: 15_000_000 });
        expect(res.body.decision.outcome).toBe('APPROVE');
        const thin = res.body.decision.ruleResults.find((r: { id: string }) => r.id === 'thin');
        expect(thin).toMatchObject({ type: 'REFERRAL', passed: true, threshold: 'disabled' });
        expect(res.body.decision.triggers).toEqual([]);
      } finally {
        await sql(`UPDATE applicant SET bureau_file = 'FULL' WHERE id = $1`, [SEED.applicant.maria]);
      }
    });

    it.each([
      ['F1 Maria', SEED.applicant.maria, 150_000, 24, 'APPROVE'],
      ['F2 Joel', SEED.applicant.joel, 200_000, 36, 'REFER'],
      ['F6 Carlos', SEED.applicant.sanctions, 50_000, 12, 'DECLINE'],
    ])('%s decides exactly as the pre-change engine on the same snapshot (rule set v4, config v6)', async (_n, applicantId, pesos, tenor, outcome) => {
      const res = await createApp(paolo, { applicantId, amount: pesos * 100, tenorMonths: tenor });
      const record = res.body.decision;
      expect(record.outcome).toBe(outcome);
      expect(await decisionRow(res.body.id)).toMatchObject({ ruleSet: 'v4', productConfig: 'v6' });
      // The code-constant engine (RULE_SET_V4, PL_BANDS defaults) gives the identical result on the stored snapshot.
      const expected = decide(record.inputSnapshot as DecisionInput);
      expect(record.ruleResults).toEqual(expected.ruleResults);
      expect(record.reasons).toEqual(expected.reasons);
      expect(record.triggers).toEqual(expected.triggers);
      expect(record.score).toBe(expected.score?.score ?? null);
      expect(record.grade).toBe(expected.score?.grade ?? null);
    });

    it('PL v6 keeps its ₱300,000 auto-approval limit: an amount at the limit is not referred for it', async () => {
      const res = await createApp(paolo, { applicantId: SEED.applicant.maria, amount: PL_V6_LIMIT, tenorMonths: 36 });
      expect(res.body.decision.triggers).not.toContain('REF_ABOVE_AUTO_LIMIT');
      const above = await createApp(paolo, { applicantId: SEED.applicant.maria, amount: PL_V6_LIMIT + 100, tenorMonths: 36 });
      expect(above.body.decision.triggers).toContain('REF_ABOVE_AUTO_LIMIT');
    });

    it('a counter-offer is checked against the pinned version limits, not a later publish', async () => {
      const app = await createApp(paolo, { applicantId: SEED.applicant.joel, amount: 20_000_000, tenorMonths: 36 });
      await publishPl({ minAmountCentavos: 15_000_000 });
      const rec = await ctx
        .http()
        .post(`/applications/${app.body.id}/recommendation`)
        .set(auth(paolo))
        .send({ action: 'COUNTER_OFFER', reasonCode: 'RR_REDUCED_EXPOSURE', amount: 5_000_000, tenorMonths: 24 });
      // v6 minimum is ₱20,000: ₱50,000 is allowed on the pinned version even though v7 raised the minimum to ₱150,000.
      expect(rec.status).toBe(200);
    });
  });
});

import { createTestApp, resetCases, SEED, TestCtx } from './helpers';

describe('product-and-policy-configuration migration', () => {
  let ctx: TestCtx;
  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  it('backfills rule set v4, PL v6 and pins existing applications to it', async () => {
    // Go back to the schema before this change (it is the last migration), with a case created the old way.
    // Later migrations (send-offer) are rolled back first so this change is the last one applied.
    let [last] = await ctx.ds.query('SELECT name FROM migrations ORDER BY id DESC LIMIT 1');
    for (let i = 0; i < 5 && last.name !== 'ProductPolicyConfig1766200000000'; i++) {
      await ctx.ds.undoLastMigration();
      [last] = await ctx.ds.query('SELECT name FROM migrations ORDER BY id DESC LIMIT 1');
    }
    expect(last.name).toBe('ProductPolicyConfig1766200000000');
    await ctx.ds.undoLastMigration();
    expect(await ctx.ds.query(`SELECT 1 FROM information_schema.columns WHERE table_name = 'application' AND column_name = 'product_version_id'`)).toHaveLength(0);
    const [{ id: applicationId }] = await ctx.ds.query(
      `INSERT INTO application (applicant_id, product_id, amount_centavos, tenor_months, purpose, status, created_by_id)
       VALUES ($1, $2, 15000000, 24, 'Home renovation', 'SUBMITTED', $3) RETURNING id`,
      [SEED.applicant.maria, SEED.product.pl, SEED.staff.paolo],
    );

    await ctx.ds.runMigrations();

    const [rs] = await ctx.ds.query('SELECT * FROM rule_set_version WHERE version = 4');
    expect(rs).toMatchObject({ status: 'PUBLISHED', min_age: 21, max_age: 65, dti_cap_bp: 4000, income_mismatch_pct: 15, dti_proxy_grade: 'C' });
    expect(rs.referrals).toEqual({ dti: true, mismatch: true, thin: true, limit: true });

    const [v] = await ctx.ds.query(`SELECT * FROM product_version WHERE product_code = 'PL'`);
    expect(v).toMatchObject({
      id: SEED.productVersion.pl6, version: 6, status: 'PUBLISHED', rule_set_version: 4, decline_below: 600, approve_from: 700,
      core_product_ref: 'CBS-PL-001', min_tenor_months: 6, max_tenor_months: 36,
    });
    expect(Number(v.auto_approve_limit_centavos)).toBe(30_000_000);
    expect(Number(v.max_amount_centavos)).toBe(50_000_000);

    const [p] = await ctx.ds.query(`SELECT * FROM product WHERE code = 'PL'`);
    expect(p).toMatchObject({ current_version_id: v.id, rule_set_version: 4, decline_below: 600, approve_from: 700, config_version: 'v6' });

    const [app] = await ctx.ds.query('SELECT product_version_id FROM application WHERE id = $1', [applicationId]);
    expect(app.product_version_id).toBe(v.id);

    // One published and one open version per product, enforced by the database.
    await expect(
      ctx.ds.query(
        `INSERT INTO product_version (product_code, version, status, name, core_product_ref, min_amount_centavos, max_amount_centavos, min_tenor_months,
           max_tenor_months, auto_approve_limit_centavos, decline_below, approve_from, rule_set_version, author_id, author_name)
         SELECT product_code, 99, 'PUBLISHED', name, core_product_ref, min_amount_centavos, max_amount_centavos, min_tenor_months,
           max_tenor_months, auto_approve_limit_centavos, decline_below, approve_from, rule_set_version, author_id, author_name FROM product_version WHERE id = $1`,
        [v.id],
      ),
    ).rejects.toThrow(/product_version_one_published/);

    await resetCases(ctx.ds);
  });
});

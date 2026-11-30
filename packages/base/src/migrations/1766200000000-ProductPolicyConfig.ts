import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Versioned products and policy rule sets (product-and-policy-configuration).
 * Backfills rule set v4 and one PUBLISHED product_version per existing product (PL v6), points `product` at it,
 * and pins every existing application to it. On a fresh database no product exists yet: the seed creates PL v6.
 */
export class ProductPolicyConfig1766200000000 implements MigrationInterface {
  name = 'ProductPolicyConfig1766200000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE rule_set_version (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        version int NOT NULL UNIQUE,
        status varchar NOT NULL CHECK (status IN ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'DISCARDED')),
        min_age int NOT NULL,
        max_age int NOT NULL,
        dti_cap_bp int NOT NULL,
        income_mismatch_pct int NOT NULL,
        dti_proxy_grade varchar NOT NULL,
        referrals jsonb NOT NULL DEFAULT '{"dti": true, "mismatch": true, "thin": true, "limit": true}',
        author_id uuid NOT NULL,
        author_name varchar NOT NULL,
        reviewer_id uuid,
        reviewer_name varchar,
        review_note text,
        submitted_at timestamptz,
        published_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    // One open (draft or in review) rule set at a time.
    await q.query(`CREATE UNIQUE INDEX rule_set_version_one_open ON rule_set_version ((1)) WHERE status IN ('DRAFT', 'IN_REVIEW')`);

    await q.query(`
      CREATE TABLE product_version (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        product_code varchar NOT NULL,
        version int NOT NULL,
        status varchar NOT NULL CHECK (status IN ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'SUPERSEDED', 'DISCARDED')),
        name varchar NOT NULL,
        core_product_ref varchar NOT NULL,
        min_amount_centavos bigint NOT NULL,
        max_amount_centavos bigint NOT NULL,
        min_tenor_months int NOT NULL,
        max_tenor_months int NOT NULL,
        auto_approve_limit_centavos bigint NOT NULL,
        required_documents jsonb NOT NULL DEFAULT '[]',
        decline_below int NOT NULL,
        approve_from int NOT NULL,
        rule_set_version int NOT NULL REFERENCES rule_set_version(version),
        author_id uuid NOT NULL,
        author_name varchar NOT NULL,
        reviewer_id uuid,
        reviewer_name varchar,
        review_note text,
        submitted_at timestamptz,
        published_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (product_code, version)
      )`);
    await q.query(`CREATE UNIQUE INDEX product_version_one_published ON product_version (product_code) WHERE status = 'PUBLISHED'`);
    await q.query(`CREATE UNIQUE INDEX product_version_one_open ON product_version (product_code) WHERE status IN ('DRAFT', 'IN_REVIEW')`);

    // Rule set v4 exactly as the code constant it replaces (RULE_SET_V4).
    await q.query(`
      INSERT INTO rule_set_version (version, status, min_age, max_age, dti_cap_bp, income_mismatch_pct, dti_proxy_grade, author_id, author_name, published_at)
      VALUES (4, 'PUBLISHED', 21, 65, 4000, 15, 'C', '00000000-0000-4000-8000-000000000000', 'Decision engine', now())`);

    await q.query(`ALTER TABLE product ADD COLUMN core_product_ref varchar`);
    await q.query(`ALTER TABLE product ADD COLUMN decline_below int`);
    await q.query(`ALTER TABLE product ADD COLUMN approve_from int`);
    await q.query(`ALTER TABLE product ADD COLUMN rule_set_version int`);
    await q.query(`ALTER TABLE product ADD COLUMN current_version_id uuid REFERENCES product_version(id)`);

    // One PUBLISHED version per existing product (PL becomes v6: config_version 'v6'), bands 600/700 (PL_BANDS), rule set v4.
    // PL v6 takes the seed's fixed id (SEED.productVersion.pl6), so seeds and tests that name it also work on a migrated database.
    await q.query(`
      INSERT INTO product_version (id, product_code, version, status, name, core_product_ref, min_amount_centavos, max_amount_centavos,
        min_tenor_months, max_tenor_months, auto_approve_limit_centavos, required_documents, decline_below, approve_from,
        rule_set_version, author_id, author_name, published_at)
      SELECT CASE WHEN code = 'PL' THEN '11000000-0000-4000-8000-000000000006'::uuid ELSE gen_random_uuid() END,
        code, regexp_replace(config_version, '\\D', '', 'g')::int, 'PUBLISHED', name, 'CBS-' || code || '-001',
        min_amount_centavos, max_amount_centavos, min_tenor_months, max_tenor_months, auto_approve_limit_centavos,
        required_documents, 600, 700, 4, '00000000-0000-4000-8000-000000000000', 'Decision engine', now()
      FROM product`);
    await q.query(`
      UPDATE product p SET core_product_ref = v.core_product_ref, decline_below = v.decline_below, approve_from = v.approve_from,
        rule_set_version = v.rule_set_version, current_version_id = v.id
      FROM product_version v WHERE v.product_code = p.code AND v.status = 'PUBLISHED'`);
    await q.query(`ALTER TABLE product ALTER COLUMN core_product_ref SET NOT NULL`);
    await q.query(`ALTER TABLE product ALTER COLUMN decline_below SET NOT NULL`);
    await q.query(`ALTER TABLE product ALTER COLUMN approve_from SET NOT NULL`);
    await q.query(`ALTER TABLE product ALTER COLUMN rule_set_version SET NOT NULL`);
    await q.query(`ALTER TABLE product ALTER COLUMN current_version_id SET NOT NULL`);

    await q.query(`ALTER TABLE application ADD COLUMN product_version_id uuid REFERENCES product_version(id)`);
    await q.query(`UPDATE application a SET product_version_id = p.current_version_id FROM product p WHERE p.id = a.product_id`);
    await q.query(`ALTER TABLE application ALTER COLUMN product_version_id SET NOT NULL`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE application DROP COLUMN product_version_id`);
    await q.query(`ALTER TABLE product DROP COLUMN current_version_id`);
    await q.query(`ALTER TABLE product DROP COLUMN rule_set_version`);
    await q.query(`ALTER TABLE product DROP COLUMN approve_from`);
    await q.query(`ALTER TABLE product DROP COLUMN decline_below`);
    await q.query(`ALTER TABLE product DROP COLUMN core_product_ref`);
    await q.query(`DROP TABLE product_version`);
    await q.query(`DROP TABLE rule_set_version`);
  }
}

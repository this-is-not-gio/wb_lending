import { MigrationInterface, QueryRunner } from 'typeorm';

export class Foundation1764300000000 implements MigrationInterface {
  name = 'Foundation1764300000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
    await q.query(`
      CREATE TABLE staff (
        id uuid PRIMARY KEY,
        name varchar NOT NULL,
        role varchar NOT NULL,
        approval_limit_centavos bigint,
        allowed_grades text[] NOT NULL DEFAULT '{}'
      )`);
    await q.query(`
      CREATE TABLE product (
        id uuid PRIMARY KEY,
        code varchar NOT NULL UNIQUE,
        name varchar NOT NULL,
        min_amount_centavos bigint NOT NULL,
        max_amount_centavos bigint NOT NULL,
        min_tenor_months int NOT NULL,
        max_tenor_months int NOT NULL,
        auto_approve_limit_centavos bigint NOT NULL,
        config_version varchar NOT NULL,
        CHECK (min_amount_centavos > 0 AND min_amount_centavos <= max_amount_centavos),
        CHECK (min_tenor_months > 0 AND min_tenor_months <= max_tenor_months)
      )`);
    await q.query(`
      CREATE TABLE applicant (
        id uuid PRIMARY KEY,
        full_name varchar NOT NULL,
        date_of_birth date NOT NULL,
        declared_monthly_income_centavos bigint NOT NULL,
        verified_monthly_income_centavos bigint NOT NULL,
        monthly_obligations_centavos bigint NOT NULL,
        years_as_customer int NOT NULL,
        sanctions_match boolean NOT NULL DEFAULT false,
        existing_default boolean NOT NULL DEFAULT false,
        bureau_file varchar NOT NULL,
        stable_inflow boolean NOT NULL DEFAULT false,
        recent_missed_payment boolean NOT NULL DEFAULT false
      )`);
    await q.query(`CREATE SEQUENCE application_ref_seq`);
    await q.query(`
      CREATE TABLE application (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        reference varchar NOT NULL UNIQUE
          DEFAULT 'APP-' || lpad(nextval('application_ref_seq')::text, 5, '0'),
        applicant_id uuid NOT NULL REFERENCES applicant(id),
        product_id uuid NOT NULL REFERENCES product(id),
        amount_centavos bigint NOT NULL CHECK (amount_centavos > 0),
        tenor_months int NOT NULL CHECK (tenor_months > 0),
        purpose varchar NOT NULL,
        status varchar NOT NULL,
        created_by_id uuid NOT NULL REFERENCES staff(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX application_status_idx ON application (status, created_at DESC)`);
    await q.query(`
      CREATE TABLE activity_history (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        application_id uuid NOT NULL REFERENCES application(id),
        actor_id uuid NOT NULL REFERENCES staff(id),
        actor_name varchar NOT NULL,
        actor_role varchar NOT NULL,
        action varchar NOT NULL,
        from_status varchar,
        to_status varchar NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX activity_history_app_idx ON activity_history (application_id, id)`);
    // Append-only at the database level as well as the API (ADR-0001 R7).
    await q.query(`
      CREATE FUNCTION forbid_history_change() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'activity_history is append-only'; END;
      $$ LANGUAGE plpgsql`);
    await q.query(`
      CREATE TRIGGER activity_history_append_only
      BEFORE UPDATE OR DELETE ON activity_history
      FOR EACH ROW EXECUTE FUNCTION forbid_history_change()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE activity_history`);
    await q.query(`DROP FUNCTION forbid_history_change`);
    await q.query(`DROP TABLE application`);
    await q.query(`DROP SEQUENCE application_ref_seq`);
    await q.query(`DROP TABLE applicant`);
    await q.query(`DROP TABLE product`);
    await q.query(`DROP TABLE staff`);
  }
}

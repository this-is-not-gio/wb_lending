import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReviewApproval1764500000000 implements MigrationInterface {
  name = 'ReviewApproval1764500000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE application DROP CONSTRAINT application_status_check`);
    await q.query(`
      ALTER TABLE application ADD CONSTRAINT application_status_check
        CHECK (status IN ('SUBMITTED', 'APPROVED', 'REFERRED', 'PENDING_APPROVAL', 'DECLINED'))`);
    await q.query(`
      ALTER TABLE application
        ADD COLUMN approved_amount_centavos bigint,
        ADD COLUMN approved_tenor_months int,
        ADD COLUMN approved_grade varchar`);
    await q.query(`
      CREATE TABLE review_action (
        id serial PRIMARY KEY,
        application_id uuid NOT NULL REFERENCES application(id),
        kind varchar NOT NULL CHECK (kind IN ('RECOMMENDATION', 'APPROVAL')),
        action varchar NOT NULL CHECK (action IN ('APPROVE', 'DECLINE', 'COUNTER_OFFER', 'RETURN')),
        actor_id uuid NOT NULL REFERENCES staff(id),
        reason_code varchar,
        note text,
        amount_centavos bigint,
        tenor_months int,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX review_action_application_idx ON review_action (application_id, id)`);
    await q.query(`
      CREATE FUNCTION forbid_review_action_change() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'review_action is append-only'; END;
      $$ LANGUAGE plpgsql`);
    await q.query(`
      CREATE TRIGGER review_action_append_only
      BEFORE UPDATE OR DELETE ON review_action
      FOR EACH ROW EXECUTE FUNCTION forbid_review_action_change()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE review_action`);
    await q.query(`DROP FUNCTION forbid_review_action_change`);
    await q.query(
      `ALTER TABLE application DROP COLUMN approved_amount_centavos, DROP COLUMN approved_tenor_months, DROP COLUMN approved_grade`,
    );
    await q.query(`ALTER TABLE application DROP CONSTRAINT application_status_check`);
    await q.query(`
      ALTER TABLE application ADD CONSTRAINT application_status_check
        CHECK (status IN ('SUBMITTED', 'APPROVED', 'REFERRED', 'DECLINED'))`);
  }
}

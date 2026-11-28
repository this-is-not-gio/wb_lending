import { MigrationInterface, QueryRunner } from 'typeorm';

export class Decisioning1764400000000 implements MigrationInterface {
  name = 'Decisioning1764400000000';

  async up(q: QueryRunner): Promise<void> {
    // New statuses (design D8). Later changes replace this constraint when they add statuses.
    await q.query(`
      ALTER TABLE application ADD CONSTRAINT application_status_check
        CHECK (status IN ('SUBMITTED', 'APPROVED', 'REFERRED', 'DECLINED'))`);

    // Roles are free-text varchar in staff / activity_history; SYSTEM (non-login actor, D6) needs no schema change.

    await q.query(`
      CREATE TABLE decision_record (
        id varchar PRIMARY KEY,
        application_id uuid NOT NULL UNIQUE REFERENCES application(id),
        outcome varchar NOT NULL CHECK (outcome IN ('APPROVE', 'REFER', 'DECLINE')),
        score int,
        grade varchar,
        probability_of_default_bp int,
        rule_set_version varchar NOT NULL,
        scorecard_version varchar NOT NULL,
        product_config_version varchar NOT NULL,
        rule_results jsonb NOT NULL,
        reasons jsonb NOT NULL,
        triggers jsonb NOT NULL,
        dti_basis_points int,
        input_snapshot jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    // Append-only at the database level as well as the API (ADR-0001 R4).
    await q.query(`
      CREATE FUNCTION forbid_decision_record_change() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'decision_record is append-only'; END;
      $$ LANGUAGE plpgsql`);
    await q.query(`
      CREATE TRIGGER decision_record_append_only
      BEFORE UPDATE OR DELETE ON decision_record
      FOR EACH ROW EXECUTE FUNCTION forbid_decision_record_change()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE decision_record`);
    await q.query(`DROP FUNCTION forbid_decision_record_change`);
    await q.query(`ALTER TABLE application DROP CONSTRAINT application_status_check`);
  }
}

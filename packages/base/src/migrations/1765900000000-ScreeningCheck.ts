import { MigrationInterface, QueryRunner } from 'typeorm';

/** AML screening checks (screening-simulator design 9). Slot chosen away from round numbers to avoid parallel-branch clashes. */
export class ScreeningCheck1765900000000 implements MigrationInterface {
  name = 'ScreeningCheck1765900000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE screening_check (
        id bigserial PRIMARY KEY,
        application_id uuid NOT NULL REFERENCES application(id),
        stage varchar NOT NULL CHECK (stage IN ('DECISION', 'RESCREEN', 'MANUAL_CLEARANCE', 'PRE_DISBURSEMENT')),
        status varchar NOT NULL CHECK (status IN ('OK', 'UNAVAILABLE')),
        match boolean,
        kind varchar,
        note text,
        actor_id uuid REFERENCES staff(id),
        actor_name varchar,
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK ((status = 'OK') = (match IS NOT NULL))
      )`);
    await q.query(`CREATE INDEX screening_check_app_idx ON screening_check (application_id, id DESC)`);
    await q.query(`
      CREATE FUNCTION forbid_screening_check_change() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'screening_check is append-only'; END;
      $$ LANGUAGE plpgsql`);
    await q.query(`
      CREATE TRIGGER screening_check_append_only
      BEFORE UPDATE OR DELETE ON screening_check
      FOR EACH ROW EXECUTE FUNCTION forbid_screening_check_change()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE screening_check`);
    await q.query(`DROP FUNCTION forbid_screening_check_change`);
  }
}

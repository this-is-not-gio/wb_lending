import { MigrationInterface, QueryRunner } from 'typeorm';

export class IntegrationsConsole1765500000000 implements MigrationInterface {
  name = 'IntegrationsConsole1765500000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE admin_audit (
        id bigserial PRIMARY KEY,
        actor_id uuid NOT NULL REFERENCES staff(id),
        actor_name varchar NOT NULL,
        actor_role varchar NOT NULL,
        action varchar NOT NULL,
        target varchar NOT NULL,
        from_value varchar,
        to_value varchar,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`
      CREATE TABLE integration_call (
        id bigserial PRIMARY KEY,
        service varchar NOT NULL,
        operation varchar NOT NULL,
        application_id uuid REFERENCES application(id),
        outcome varchar NOT NULL CHECK (outcome IN ('OK', 'OUTAGE', 'TIMEOUT', 'ERROR')),
        latency_ms int NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX integration_call_created_idx ON integration_call (created_at DESC)`);
    await q.query(`CREATE INDEX integration_call_service_created_idx ON integration_call (service, created_at DESC)`);
    await q.query(`
      CREATE FUNCTION forbid_admin_audit_change() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'admin_audit is append-only'; END;
      $$ LANGUAGE plpgsql`);
    await q.query(`
      CREATE TRIGGER admin_audit_append_only
      BEFORE UPDATE OR DELETE ON admin_audit
      FOR EACH ROW EXECUTE FUNCTION forbid_admin_audit_change()`);
    await q.query(`
      CREATE FUNCTION forbid_integration_call_change() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'integration_call is append-only'; END;
      $$ LANGUAGE plpgsql`);
    await q.query(`
      CREATE TRIGGER integration_call_append_only
      BEFORE UPDATE OR DELETE ON integration_call
      FOR EACH ROW EXECUTE FUNCTION forbid_integration_call_change()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE integration_call`);
    await q.query(`DROP FUNCTION forbid_integration_call_change`);
    await q.query(`DROP TABLE admin_audit`);
    await q.query(`DROP FUNCTION forbid_admin_audit_change`);
  }
}

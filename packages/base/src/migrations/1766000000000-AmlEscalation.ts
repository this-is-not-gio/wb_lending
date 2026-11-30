import { MigrationInterface, QueryRunner } from 'typeorm';

export class AmlEscalation1766000000000 implements MigrationInterface {
  name = 'AmlEscalation1766000000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE aml_escalation (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        application_id uuid NOT NULL UNIQUE REFERENCES application(id),
        decision_record_id varchar NOT NULL REFERENCES decision_record(id),
        screening jsonb NOT NULL,
        reason_codes text[] NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX aml_escalation_created_idx ON aml_escalation (created_at DESC)`);
    // Append-only (ADR-0001 R7), reusing the history trigger function.
    await q.query(`
      CREATE TRIGGER aml_escalation_append_only
      BEFORE UPDATE OR DELETE ON aml_escalation
      FOR EACH ROW EXECUTE FUNCTION forbid_history_change()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE aml_escalation`);
  }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

export class CollectionsQueue1765100000000 implements MigrationInterface {
  name = 'CollectionsQueue1765100000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE installment ADD COLUMN paid_centavos bigint NOT NULL DEFAULT 0 CHECK (paid_centavos >= 0)`);
    await q.query(`
      CREATE TABLE collection_activity (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        loan_account_id uuid NOT NULL REFERENCES loan_account(id),
        channel varchar NOT NULL CHECK (channel IN ('SMS', 'CALL')),
        outcome varchar,
        summary text NOT NULL,
        automated boolean NOT NULL DEFAULT false,
        actor_id uuid REFERENCES staff(id),
        occurred_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX collection_activity_loan_idx ON collection_activity (loan_account_id, occurred_at DESC)`);
    // Append-only (ADR-0001 R7), reusing the history trigger function.
    await q.query(`
      CREATE TRIGGER collection_activity_append_only
      BEFORE UPDATE OR DELETE ON collection_activity
      FOR EACH ROW EXECUTE FUNCTION forbid_history_change()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE collection_activity`);
    await q.query(`ALTER TABLE installment DROP COLUMN paid_centavos`);
  }
}

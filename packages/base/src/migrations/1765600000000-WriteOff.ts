import { MigrationInterface, QueryRunner } from 'typeorm';

export class WriteOff1765600000000 implements MigrationInterface {
  name = 'WriteOff1765600000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE write_off_request (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        loan_account_id uuid NOT NULL REFERENCES loan_account(id),
        reason text NOT NULL CHECK (length(trim(reason)) > 0),
        status varchar NOT NULL CHECK (status IN ('RECOMMENDED', 'WRITTEN_OFF', 'REJECTED')),
        amount_centavos bigint NOT NULL CHECK (amount_centavos > 0),
        recommended_by uuid NOT NULL REFERENCES staff(id),
        recommended_at timestamptz NOT NULL,
        approved_by uuid REFERENCES staff(id),
        approved_at timestamptz,
        rejected_by uuid REFERENCES staff(id),
        rejected_reason text,
        rejected_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK (status <> 'WRITTEN_OFF' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)),
        CHECK (status <> 'REJECTED' OR (rejected_by IS NOT NULL AND rejected_at IS NOT NULL AND rejected_reason IS NOT NULL))
      )`);
    await q.query(`CREATE INDEX write_off_request_loan_idx ON write_off_request (loan_account_id, created_at DESC)`);
    // One live request per loan, also under a race (the service answers with a clean 422 first).
    await q.query(`
      CREATE UNIQUE INDEX write_off_request_one_live_idx ON write_off_request (loan_account_id)
      WHERE status IN ('RECOMMENDED', 'WRITTEN_OFF')`);
    await q.query(`
      CREATE TABLE write_off_recovery (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        write_off_request_id uuid NOT NULL REFERENCES write_off_request(id),
        amount_centavos bigint NOT NULL CHECK (amount_centavos > 0),
        received_on date NOT NULL,
        note text,
        recorded_by uuid NOT NULL REFERENCES staff(id),
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX write_off_recovery_request_idx ON write_off_recovery (write_off_request_id, created_at)`);
    // Append-only (ADR-0001 R7), reusing the history trigger function.
    await q.query(`
      CREATE TRIGGER write_off_recovery_append_only
      BEFORE UPDATE OR DELETE ON write_off_recovery
      FOR EACH ROW EXECUTE FUNCTION forbid_history_change()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE write_off_recovery`);
    await q.query(`DROP TABLE write_off_request`);
  }
}

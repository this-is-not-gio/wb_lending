import { MigrationInterface, QueryRunner } from 'typeorm';

export class PromiseToPay1765300000000 implements MigrationInterface {
  name = 'PromiseToPay1765300000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE promise_to_pay (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        loan_account_id uuid NOT NULL REFERENCES loan_account(id),
        amount_centavos bigint NOT NULL CHECK (amount_centavos > 0),
        pay_by date NOT NULL,
        overdue_at_promise_centavos bigint NOT NULL CHECK (overdue_at_promise_centavos >= 0),
        recorded_by uuid NOT NULL REFERENCES staff(id),
        recorded_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX promise_to_pay_loan_idx ON promise_to_pay (loan_account_id, recorded_at DESC)`);
    // Append-only (ADR-0001 R7), reusing the history trigger function.
    await q.query(`
      CREATE TRIGGER promise_to_pay_append_only
      BEFORE UPDATE OR DELETE ON promise_to_pay
      FOR EACH ROW EXECUTE FUNCTION forbid_history_change()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE promise_to_pay`);
  }
}

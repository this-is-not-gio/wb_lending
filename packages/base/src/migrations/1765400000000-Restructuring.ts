import { MigrationInterface, QueryRunner } from 'typeorm';

export class Restructuring1765400000000 implements MigrationInterface {
  name = 'Restructuring1765400000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE restructure_request (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        loan_account_id uuid NOT NULL REFERENCES loan_account(id),
        source varchar NOT NULL CHECK (source IN ('BORROWER', 'COLLECTOR')),
        reason text NOT NULL,
        status varchar NOT NULL CHECK (status IN ('REQUESTED', 'PROPOSED', 'APPROVED', 'BOOKED', 'REJECTED')),
        tenor_months int CHECK (tenor_months BETWEEN 1 AND 36),
        holiday boolean,
        outstanding_principal_centavos bigint CHECK (outstanding_principal_centavos > 0),
        preview jsonb,
        proposed_by uuid REFERENCES staff(id),
        proposed_at timestamptz,
        approved_by uuid REFERENCES staff(id),
        approved_at timestamptz,
        booked_at timestamptz,
        rejected_by uuid REFERENCES staff(id),
        rejected_reason text,
        rejected_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX restructure_request_loan_idx ON restructure_request (loan_account_id, created_at DESC)`);
    // One active request per loan, also under a race (the service answers with a clean 422 first).
    await q.query(`
      CREATE UNIQUE INDEX restructure_request_one_active_idx ON restructure_request (loan_account_id)
      WHERE status IN ('REQUESTED', 'PROPOSED', 'APPROVED')`);
    // A superseded installment keeps its row (and its paid amount) for history; the new schedule is added beside it.
    await q.query(`ALTER TABLE installment ADD COLUMN superseded_by uuid NULL REFERENCES restructure_request(id)`);
    await q.query(`CREATE INDEX installment_superseded_idx ON installment (superseded_by) WHERE superseded_by IS NOT NULL`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX installment_superseded_idx`);
    await q.query(`ALTER TABLE installment DROP COLUMN superseded_by`);
    await q.query(`DROP TABLE restructure_request`);
  }
}

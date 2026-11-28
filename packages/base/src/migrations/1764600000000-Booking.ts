import { MigrationInterface, QueryRunner } from 'typeorm';

export class Booking1764600000000 implements MigrationInterface {
  name = 'Booking1764600000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE application DROP CONSTRAINT application_status_check`);
    await q.query(`
      ALTER TABLE application ADD CONSTRAINT application_status_check
        CHECK (status IN ('SUBMITTED', 'APPROVED', 'REFERRED', 'PENDING_APPROVAL', 'DECLINED', 'PENDING_CHECKER', 'DISBURSED'))`);

    await q.query(`
      CREATE TABLE booking_request (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        application_id uuid NOT NULL REFERENCES application(id),
        prepared_by uuid NOT NULL REFERENCES staff(id),
        amount_centavos bigint NOT NULL,
        tenor_months int NOT NULL,
        grade varchar NOT NULL,
        monthly_rate_bps int NOT NULL,
        total_interest_centavos bigint NOT NULL,
        processing_fee_centavos bigint NOT NULL,
        total_repayable_centavos bigint NOT NULL,
        first_due_date date NOT NULL,
        status varchar NOT NULL CHECK (status IN ('PENDING', 'CONFIRMING', 'REJECTED', 'COMPLETED')),
        last_error text,
        attempt_started_at timestamptz,
        checked_by uuid REFERENCES staff(id),
        reject_note text,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    // At most one open request per application.
    await q.query(`
      CREATE UNIQUE INDEX booking_request_open_uq ON booking_request (application_id)
        WHERE status IN ('PENDING', 'CONFIRMING')`);

    await q.query(`
      CREATE TABLE loan_account (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        application_id uuid NOT NULL UNIQUE REFERENCES application(id),
        booking_request_id uuid NOT NULL REFERENCES booking_request(id),
        account_number varchar NOT NULL UNIQUE,
        principal_centavos bigint NOT NULL,
        tenor_months int NOT NULL,
        grade varchar NOT NULL,
        monthly_rate_bps int NOT NULL,
        total_interest_centavos bigint NOT NULL,
        processing_fee_centavos bigint NOT NULL,
        total_repayable_centavos bigint NOT NULL,
        first_due_date date NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`
      CREATE TABLE installment (
        id serial PRIMARY KEY,
        loan_account_id uuid NOT NULL REFERENCES loan_account(id),
        number int NOT NULL,
        due_date date NOT NULL,
        principal_centavos bigint NOT NULL,
        interest_centavos bigint NOT NULL,
        total_centavos bigint NOT NULL,
        UNIQUE (loan_account_id, number)
      )`);
    await q.query(`
      CREATE TABLE disbursement (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        loan_account_id uuid NOT NULL UNIQUE REFERENCES loan_account(id),
        reference varchar NOT NULL,
        amount_centavos bigint NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`
      CREATE TABLE idempotency_record (
        key varchar NOT NULL,
        endpoint varchar NOT NULL,
        actor_id uuid NOT NULL,
        request_hash varchar NOT NULL,
        state varchar NOT NULL CHECK (state IN ('IN_PROGRESS', 'DONE')),
        status_code int,
        response_body jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (key, endpoint)
      )`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE idempotency_record`);
    await q.query(`DROP TABLE disbursement`);
    await q.query(`DROP TABLE installment`);
    await q.query(`DROP TABLE loan_account`);
    await q.query(`DROP TABLE booking_request`);
    await q.query(`ALTER TABLE application DROP CONSTRAINT application_status_check`);
    await q.query(`
      ALTER TABLE application ADD CONSTRAINT application_status_check
        CHECK (status IN ('SUBMITTED', 'APPROVED', 'REFERRED', 'PENDING_APPROVAL', 'DECLINED'))`);
  }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

export class BorrowerPortal1766100000000 implements MigrationInterface {
  name = 'BorrowerPortal1766100000000';

  async up(q: QueryRunner): Promise<void> {
    // Borrowers are not staff: their applicant id is stored as the creator, actor and uploader (design D3/D4).
    await q.query(`ALTER TABLE application DROP CONSTRAINT IF EXISTS application_created_by_id_fkey`);
    await q.query(`ALTER TABLE activity_history DROP CONSTRAINT IF EXISTS activity_history_actor_id_fkey`);
    await q.query(`ALTER TABLE document DROP CONSTRAINT IF EXISTS document_uploaded_by_id_fkey`);

    await q.query(`ALTER TABLE application DROP CONSTRAINT application_status_check`);
    await q.query(`
      ALTER TABLE application ADD CONSTRAINT application_status_check
        CHECK (status IN ('SUBMITTED', 'APPROVED', 'REFERRED', 'PENDING_APPROVAL', 'PENDING_COMMITTEE', 'DECLINED', 'PENDING_CHECKER', 'DISBURSED',
                          'INFO_REQUESTED', 'WITHDRAWN', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'SIGNED'))`);
    await q.query(`ALTER TABLE application ADD COLUMN offer_decline_reason text`);

    await q.query(`
      CREATE TABLE application_consent (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        application_id uuid NOT NULL UNIQUE REFERENCES application(id),
        credit_check boolean NOT NULL,
        data_processing boolean NOT NULL,
        terms boolean NOT NULL,
        terms_version varchar NOT NULL,
        channel varchar NOT NULL,
        consented_at timestamptz NOT NULL DEFAULT now()
      )`);

    await q.query(`ALTER TABLE document ADD COLUMN uploaded_by_applicant_id uuid REFERENCES applicant(id)`);
    await q.query(`ALTER TABLE information_request ADD COLUMN borrower_responded_at timestamptz`);
    await q.query(`ALTER TABLE information_request ADD COLUMN borrower_note text`);

    await q.query(`
      CREATE TABLE signature_certificate (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        application_id uuid NOT NULL UNIQUE REFERENCES application(id),
        envelope_id varchar NOT NULL,
        signer_applicant_id uuid NOT NULL,
        signer_name varchar NOT NULL,
        signed_at timestamptz NOT NULL,
        document_hash varchar NOT NULL,
        terms_version varchar NOT NULL,
        channel varchar NOT NULL
      )`);
    await q.query(`
      CREATE FUNCTION forbid_signature_certificate_change() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'signature_certificate is append-only'; END;
      $$ LANGUAGE plpgsql`);
    await q.query(`
      CREATE TRIGGER signature_certificate_append_only
      BEFORE UPDATE OR DELETE ON signature_certificate
      FOR EACH ROW EXECUTE FUNCTION forbid_signature_certificate_change()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE signature_certificate`);
    await q.query(`DROP FUNCTION forbid_signature_certificate_change`);
    await q.query(`ALTER TABLE information_request DROP COLUMN borrower_note`);
    await q.query(`ALTER TABLE information_request DROP COLUMN borrower_responded_at`);
    await q.query(`ALTER TABLE document DROP COLUMN uploaded_by_applicant_id`);
    await q.query(`DROP TABLE application_consent`);
    await q.query(`ALTER TABLE application DROP COLUMN offer_decline_reason`);
    await q.query(`ALTER TABLE application DROP CONSTRAINT application_status_check`);
    await q.query(`
      ALTER TABLE application ADD CONSTRAINT application_status_check
        CHECK (status IN ('SUBMITTED', 'APPROVED', 'REFERRED', 'PENDING_APPROVAL', 'PENDING_COMMITTEE', 'DECLINED', 'PENDING_CHECKER', 'DISBURSED',
                          'INFO_REQUESTED', 'WITHDRAWN'))`);
    // Foreign keys to staff are not restored: borrower-created rows would violate them.
  }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

export class InformationRequest1765000000000 implements MigrationInterface {
  name = 'InformationRequest1765000000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE application DROP CONSTRAINT application_status_check`);
    await q.query(`
      ALTER TABLE application ADD CONSTRAINT application_status_check
        CHECK (status IN ('SUBMITTED', 'APPROVED', 'REFERRED', 'PENDING_APPROVAL', 'DECLINED', 'PENDING_CHECKER', 'DISBURSED',
                          'INFO_REQUESTED', 'WITHDRAWN'))`);

    // Informational assignee set by Reassign; it never restricts who may act on the case.
    await q.query(`ALTER TABLE application ADD COLUMN assigned_officer_id uuid REFERENCES staff(id)`);

    await q.query(`
      CREATE TABLE information_request (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        application_id uuid NOT NULL REFERENCES application(id),
        items jsonb NOT NULL DEFAULT '[]',
        message text,
        status varchar NOT NULL CHECK (status IN ('OPEN', 'COMPLIED', 'WITHDRAWN')),
        requested_by uuid NOT NULL REFERENCES staff(id),
        requested_at timestamptz NOT NULL DEFAULT now(),
        closed_by uuid REFERENCES staff(id),
        closed_at timestamptz
      )`);
    await q.query(`CREATE INDEX information_request_application_idx ON information_request (application_id, requested_at)`);
    // At most one open request per application.
    await q.query(`CREATE UNIQUE INDEX information_request_open_uq ON information_request (application_id) WHERE status = 'OPEN'`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE information_request`);
    await q.query(`ALTER TABLE application DROP COLUMN assigned_officer_id`);
    await q.query(`ALTER TABLE application DROP CONSTRAINT application_status_check`);
    // Fails if any row still uses INFO_REQUESTED or WITHDRAWN; acceptable for the MVP (design: Migration Plan).
    await q.query(`
      ALTER TABLE application ADD CONSTRAINT application_status_check
        CHECK (status IN ('SUBMITTED', 'APPROVED', 'REFERRED', 'PENDING_APPROVAL', 'DECLINED', 'PENDING_CHECKER', 'DISBURSED'))`);
  }
}

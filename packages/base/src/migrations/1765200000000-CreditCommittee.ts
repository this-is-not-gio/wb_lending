import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreditCommittee1765200000000 implements MigrationInterface {
  name = 'CreditCommittee1765200000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE application DROP CONSTRAINT application_status_check`);
    await q.query(`
      ALTER TABLE application ADD CONSTRAINT application_status_check
        CHECK (status IN ('SUBMITTED', 'APPROVED', 'REFERRED', 'PENDING_APPROVAL', 'PENDING_COMMITTEE', 'DECLINED', 'PENDING_CHECKER', 'DISBURSED',
                          'INFO_REQUESTED', 'WITHDRAWN'))`);

    await q.query(`ALTER TABLE staff ADD COLUMN committee_member boolean NOT NULL DEFAULT false`);

    await q.query(`
      CREATE TABLE committee_case (
        application_id uuid PRIMARY KEY REFERENCES application(id),
        routed_by uuid NOT NULL REFERENCES staff(id),
        reason varchar NOT NULL,
        note text NOT NULL,
        quorum int NOT NULL,
        member_count int NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);

    await q.query(`
      CREATE TABLE committee_vote (
        id serial PRIMARY KEY,
        application_id uuid NOT NULL REFERENCES application(id),
        member_id uuid NOT NULL REFERENCES staff(id),
        vote varchar NOT NULL CHECK (vote IN ('APPROVE', 'APPROVE_WITH_CONDITIONS', 'DECLINE')),
        conditions text,
        note text,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT committee_vote_one_per_member UNIQUE (application_id, member_id)
      )`);

    await q.query(`
      CREATE TABLE committee_resolution (
        application_id uuid PRIMARY KEY REFERENCES application(id),
        outcome varchar NOT NULL CHECK (outcome IN ('APPROVED', 'DECLINED')),
        conditions text,
        minutes text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);

    await q.query(`
      CREATE FUNCTION forbid_committee_change() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END;
      $$ LANGUAGE plpgsql`);
    for (const table of ['committee_vote', 'committee_resolution']) {
      await q.query(`
        CREATE TRIGGER ${table}_append_only
        BEFORE UPDATE OR DELETE ON ${table}
        FOR EACH ROW EXECUTE FUNCTION forbid_committee_change()`);
    }
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE committee_resolution`);
    await q.query(`DROP TABLE committee_vote`);
    await q.query(`DROP FUNCTION forbid_committee_change`);
    await q.query(`DROP TABLE committee_case`);
    await q.query(`ALTER TABLE staff DROP COLUMN committee_member`);
    await q.query(`ALTER TABLE application DROP CONSTRAINT application_status_check`);
    await q.query(`
      ALTER TABLE application ADD CONSTRAINT application_status_check
        CHECK (status IN ('SUBMITTED', 'APPROVED', 'REFERRED', 'PENDING_APPROVAL', 'DECLINED', 'PENDING_CHECKER', 'DISBURSED',
                          'INFO_REQUESTED', 'WITHDRAWN'))`);
  }
}

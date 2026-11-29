import { MigrationInterface, QueryRunner } from 'typeorm';

export class ApplicantEmployer1764800000000 implements MigrationInterface {
  name = 'ApplicantEmployer1764800000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE applicant ADD COLUMN employer varchar(200)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE applicant DROP COLUMN employer`);
  }
}

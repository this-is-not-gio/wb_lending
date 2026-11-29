import { MigrationInterface, QueryRunner } from 'typeorm';

export class ApplicationDrafts1764900000000 implements MigrationInterface {
  name = 'ApplicationDrafts1764900000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE application_draft (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        applicant_id uuid NOT NULL REFERENCES applicant(id),
        product_id uuid REFERENCES product(id),
        amount_centavos bigint,
        tenor_months int,
        purpose varchar(200),
        created_by_id uuid NOT NULL REFERENCES staff(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX application_draft_created_by_idx ON application_draft (created_by_id)`);
    await q.query(`ALTER TABLE document ADD COLUMN draft_id uuid REFERENCES application_draft(id) ON DELETE SET NULL`);
    await q.query(`CREATE INDEX document_draft_id_idx ON document (draft_id)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE document DROP COLUMN draft_id`);
    await q.query(`DROP TABLE application_draft`);
  }
}

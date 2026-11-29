import { MigrationInterface, QueryRunner } from 'typeorm';

export class ApplicationDocuments1764700000000 implements MigrationInterface {
  name = 'ApplicationDocuments1764700000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE product ADD COLUMN required_documents jsonb NOT NULL DEFAULT '[]'`);
    await q.query(`UPDATE product SET required_documents = $1::jsonb WHERE code = 'PL'`, [
      JSON.stringify([
        { type: 'GOVERNMENT_ID', label: 'Government ID' },
        { type: 'PAYSLIP', label: 'Payslip (latest month)' },
      ]),
    ]);
    await q.query(`
      CREATE TABLE document (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        type varchar(40) NOT NULL,
        file_name varchar(255) NOT NULL,
        content_type varchar(40) NOT NULL,
        size_bytes int NOT NULL,
        content bytea NOT NULL,
        uploaded_by_id uuid NOT NULL REFERENCES staff(id),
        uploaded_at timestamptz NOT NULL DEFAULT now(),
        application_id uuid REFERENCES application(id)
      )`);
    await q.query(`CREATE INDEX document_application_id_idx ON document (application_id)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE document`);
    await q.query(`ALTER TABLE product DROP COLUMN required_documents`);
  }
}

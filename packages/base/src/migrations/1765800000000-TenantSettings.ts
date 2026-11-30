import { MigrationInterface, QueryRunner } from 'typeorm';

export class TenantSettings1765800000000 implements MigrationInterface {
  name = 'TenantSettings1765800000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE tenant_module (
        key varchar PRIMARY KEY CHECK (key IN ('COLLECTIONS', 'EMAIL_INTAKE')),
        enabled boolean NOT NULL DEFAULT true,
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`INSERT INTO tenant_module (key, enabled) VALUES ('COLLECTIONS', true), ('EMAIL_INTAKE', true)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE tenant_module`);
  }
}

import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Mutable on/off flag for an optional module. Its history lives in `admin_audit` (R7). */
@Entity('tenant_module')
export class TenantModule {
  @PrimaryColumn({ type: 'varchar' })
  key: string;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt: Date;
}

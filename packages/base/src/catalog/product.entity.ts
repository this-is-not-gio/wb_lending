import { Column, Entity, PrimaryColumn } from 'typeorm';
import { bigintCentavos } from '@wb-lending/core';
import { RequiredDocument } from '../documents/document-type';

@Entity('product')
export class Product {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ unique: true })
  code: string;

  @Column()
  name: string;

  @Column({ name: 'min_amount_centavos', type: 'bigint', transformer: bigintCentavos })
  minAmountCentavos: number;

  @Column({ name: 'max_amount_centavos', type: 'bigint', transformer: bigintCentavos })
  maxAmountCentavos: number;

  @Column({ name: 'min_tenor_months', type: 'int' })
  minTenorMonths: number;

  @Column({ name: 'max_tenor_months', type: 'int' })
  maxTenorMonths: number;

  @Column({ name: 'auto_approve_limit_centavos', type: 'bigint', transformer: bigintCentavos })
  autoApproveLimitCentavos: number;

  @Column({ name: 'config_version' })
  configVersion: string;

  /** Core-banking product reference. Projected from the published version (see configuration module). */
  @Column({ name: 'core_product_ref', type: 'varchar' })
  coreProductRef: string;

  @Column({ name: 'decline_below', type: 'int' })
  declineBelow: number;

  @Column({ name: 'approve_from', type: 'int' })
  approveFrom: number;

  @Column({ name: 'rule_set_version', type: 'int' })
  ruleSetVersion: number;

  /** The PUBLISHED product_version this row projects. Written only inside the publish transaction. */
  @Column({ name: 'current_version_id', type: 'uuid' })
  currentVersionId: string;

  /** Document types an application for this product must include. */
  @Column({ name: 'required_documents', type: 'jsonb', default: () => `'[]'` })
  requiredDocuments: RequiredDocument[];
}

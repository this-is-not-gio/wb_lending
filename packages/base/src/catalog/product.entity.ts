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

  /** Document types an application for this product must include. */
  @Column({ name: 'required_documents', type: 'jsonb', default: () => `'[]'` })
  requiredDocuments: RequiredDocument[];
}

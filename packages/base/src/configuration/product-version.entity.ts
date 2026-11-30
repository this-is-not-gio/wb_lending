import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { bigintCentavos } from '@wb-lending/core';
import type { RequiredDocument } from '../documents/document-type';
import type { ConfigStatus } from './config-types';

/** One immutable-once-published version of a loan product. `product` is the projection of the PUBLISHED one. */
@Entity('product_version')
export class ProductVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'product_code', type: 'varchar' })
  productCode: string;

  @Column({ type: 'int' })
  version: number;

  @Column({ type: 'varchar' })
  status: ConfigStatus;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ name: 'core_product_ref', type: 'varchar' })
  coreProductRef: string;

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

  @Column({ name: 'required_documents', type: 'jsonb', default: () => `'[]'` })
  requiredDocuments: RequiredDocument[];

  @Column({ name: 'decline_below', type: 'int' })
  declineBelow: number;

  @Column({ name: 'approve_from', type: 'int' })
  approveFrom: number;

  @Column({ name: 'rule_set_version', type: 'int' })
  ruleSetVersion: number;

  @Column({ name: 'author_id', type: 'uuid' })
  authorId: string;

  @Column({ name: 'author_name', type: 'varchar' })
  authorName: string;

  @Column({ name: 'reviewer_id', type: 'uuid', nullable: true })
  reviewerId: string | null;

  @Column({ name: 'reviewer_name', type: 'varchar', nullable: true })
  reviewerName: string | null;

  @Column({ name: 'review_note', type: 'text', nullable: true })
  reviewNote: string | null;

  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt: Date | null;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

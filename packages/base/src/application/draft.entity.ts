import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { bigintCentavos } from '@wb-lending/core';
import { Applicant } from '../catalog/applicant.entity';
import { Product } from '../catalog/product.entity';

/**
 * A partly filled application saved for later. It is not an application: no status, reference or decision,
 * and nothing that lists or queues applications reads this table.
 */
@Entity('application_draft')
export class ApplicationDraft {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'applicant_id', type: 'uuid' })
  applicantId: string;

  @ManyToOne(() => Applicant)
  @JoinColumn({ name: 'applicant_id' })
  applicant?: Applicant;

  @Column({ name: 'product_id', type: 'uuid', nullable: true })
  productId: string | null;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product?: Product | null;

  @Column({ name: 'amount_centavos', type: 'bigint', nullable: true, transformer: bigintCentavos })
  amountCentavos: number | null;

  @Column({ name: 'tenor_months', type: 'int', nullable: true })
  tenorMonths: number | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  purpose: string | null;

  /** "Form", "Partner spreadsheet, row N" or "Email from <sender>". Set at creation, never changed. */
  @Column({ type: 'varchar', length: 200, default: 'Form' })
  source: string;

  /** Extraction flags, recomputed on every save (draftFlags). */
  @Column({ type: 'jsonb', default: () => `'[]'` })
  flags: string[];

  @Column({ name: 'intake_batch_id', type: 'uuid', nullable: true })
  intakeBatchId: string | null;

  @Column({ name: 'created_by_id', type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

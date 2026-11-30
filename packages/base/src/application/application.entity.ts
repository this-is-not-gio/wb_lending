import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { bigintCentavos } from '@wb-lending/core';
import { Applicant } from '../catalog/applicant.entity';
import { Product } from '../catalog/product.entity';
import { ProductVersion } from '../configuration/product-version.entity';

/** Later changes add statuses here and move between them only through transition(). */
export enum ApplicationStatus {
  SUBMITTED = 'SUBMITTED',
  APPROVED = 'APPROVED',
  REFERRED = 'REFERRED',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  PENDING_COMMITTEE = 'PENDING_COMMITTEE',
  DECLINED = 'DECLINED',
  PENDING_CHECKER = 'PENDING_CHECKER',
  DISBURSED = 'DISBURSED',
  /** Waiting on the borrower after an information request; no SLA, still in the loan officer queue. */
  INFO_REQUESTED = 'INFO_REQUESTED',
  /** Terminal: the officer ended the application before approval. */
  WITHDRAWN = 'WITHDRAWN',
  /** An approver sent the approved offer; the case is held here until the borrower accepts or declines (send-offer). */
  OFFER_SENT = 'OFFER_SENT',
  /** The borrower accepted the approved offer and has yet to sign the agreement (borrower-portal). */
  OFFER_ACCEPTED = 'OFFER_ACCEPTED',
  /** Terminal: the borrower declined the approved offer. */
  OFFER_DECLINED = 'OFFER_DECLINED',
  /** The borrower e-signed the agreement; loan ops may now prepare booking. */
  SIGNED = 'SIGNED',
}

@Entity('application')
export class Application {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Human-readable reference, e.g. APP-00001 (DB sequence). */
  @Column({ insert: false, update: false })
  reference: string;

  @Column({ name: 'applicant_id', type: 'uuid' })
  applicantId: string;

  @ManyToOne(() => Applicant)
  @JoinColumn({ name: 'applicant_id' })
  applicant?: Applicant;

  @Column({ name: 'product_id', type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product?: Product;

  /** The product version this application was created on. Decisioning uses it, never a later version. */
  @Column({ name: 'product_version_id', type: 'uuid' })
  productVersionId: string;

  @ManyToOne(() => ProductVersion)
  @JoinColumn({ name: 'product_version_id' })
  productVersion?: ProductVersion;

  @Column({ name: 'amount_centavos', type: 'bigint', transformer: bigintCentavos })
  amountCentavos: number;

  @Column({ name: 'tenor_months', type: 'int' })
  tenorMonths: number;

  @Column()
  purpose: string;

  /** Set on approval after review (design D4); null for auto-approved cases, whose terms are the requested ones. */
  @Column({ name: 'approved_amount_centavos', type: 'bigint', nullable: true, transformer: bigintCentavos })
  approvedAmountCentavos: number | null;

  @Column({ name: 'approved_tenor_months', type: 'int', nullable: true })
  approvedTenorMonths: number | null;

  @Column({ name: 'approved_grade', type: 'varchar', nullable: true })
  approvedGrade: string | null;

  @Column({ type: 'varchar' })
  status: string;

  @Column({ name: 'offer_decline_reason', type: 'text', nullable: true })
  offerDeclineReason: string | null;

  /** Staff id, or the applicant id when the borrower applied through the portal (no FK). */
  @Column({ name: 'created_by_id', type: 'uuid' })
  createdById: string;

  /** Informational only (set by Reassign): it never locks the case to this officer. Null until first assigned. */
  @Column({ name: 'assigned_officer_id', type: 'uuid', nullable: true })
  assignedOfficerId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

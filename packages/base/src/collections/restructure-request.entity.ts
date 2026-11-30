import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { bigintCentavos } from '@wb-lending/core';
import type { PreviewInstallment, RestructureSource, RestructureStatus } from './restructure-rules';

/**
 * A restructure request on a delinquent loan (LND-CLX-005). Unlike a promise, its status is a real workflow state, so it
 * is stored and moved only by guarded `UPDATE ... WHERE status = <expected>` statements. Every transition also writes an
 * activity_history row.
 */
@Entity('restructure_request')
export class RestructureRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'loan_account_id', type: 'uuid' })
  loanAccountId: string;

  @Column({ type: 'varchar' })
  source: RestructureSource;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'varchar' })
  status: RestructureStatus;

  @Column({ name: 'tenor_months', type: 'int', nullable: true })
  tenorMonths: number | null;

  @Column({ type: 'boolean', nullable: true })
  holiday: boolean | null;

  /** Outstanding principal when the terms were proposed; the approver's authority is checked against it. */
  @Column({ name: 'outstanding_principal_centavos', type: 'bigint', nullable: true, transformer: bigintCentavos })
  outstandingPrincipalCentavos: number | null;

  /** The proposed new schedule, computed at proposal time. */
  @Column({ type: 'jsonb', nullable: true })
  preview: PreviewInstallment[] | null;

  @Column({ name: 'proposed_by', type: 'uuid', nullable: true })
  proposedBy: string | null;

  @Column({ name: 'proposed_at', type: 'timestamptz', nullable: true })
  proposedAt: Date | null;

  @Column({ name: 'approved_by', type: 'uuid', nullable: true })
  approvedBy: string | null;

  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true })
  approvedAt: Date | null;

  @Column({ name: 'booked_at', type: 'timestamptz', nullable: true })
  bookedAt: Date | null;

  @Column({ name: 'rejected_by', type: 'uuid', nullable: true })
  rejectedBy: string | null;

  @Column({ name: 'rejected_reason', type: 'text', nullable: true })
  rejectedReason: string | null;

  @Column({ name: 'rejected_at', type: 'timestamptz', nullable: true })
  rejectedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

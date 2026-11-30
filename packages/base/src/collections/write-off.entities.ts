import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { bigintCentavos } from '@wb-lending/core';
import type { WriteOffStatus } from './write-off-rules';

/**
 * A write-off request on a loan at 120+ DPD (LND-CLX-008). Its status is moved only by guarded
 * `UPDATE ... WHERE status = <expected>` statements, each with an activity_history row. A loan is written off when it has
 * a WRITTEN_OFF request (write-off design D5): there is no flag on loan_account.
 */
@Entity('write_off_request')
export class WriteOffRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'loan_account_id', type: 'uuid' })
  loanAccountId: string;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'varchar' })
  status: WriteOffStatus;

  /** Outstanding principal at recommendation; the approver's authority is checked against it. */
  @Column({ name: 'amount_centavos', type: 'bigint', transformer: bigintCentavos })
  amountCentavos: number;

  @Column({ name: 'recommended_by', type: 'uuid' })
  recommendedBy: string;

  @Column({ name: 'recommended_at', type: 'timestamptz' })
  recommendedAt: Date;

  @Column({ name: 'approved_by', type: 'uuid', nullable: true })
  approvedBy: string | null;

  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true })
  approvedAt: Date | null;

  @Column({ name: 'rejected_by', type: 'uuid', nullable: true })
  rejectedBy: string | null;

  @Column({ name: 'rejected_reason', type: 'text', nullable: true })
  rejectedReason: string | null;

  @Column({ name: 'rejected_at', type: 'timestamptz', nullable: true })
  rejectedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

/** Money recovered after a write-off. Append-only (a DB trigger refuses UPDATE and DELETE). */
@Entity('write_off_recovery')
export class WriteOffRecovery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'write_off_request_id', type: 'uuid' })
  writeOffRequestId: string;

  @Column({ name: 'amount_centavos', type: 'bigint', transformer: bigintCentavos })
  amountCentavos: number;

  @Column({ name: 'received_on', type: 'date' })
  receivedOn: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'recorded_by', type: 'uuid' })
  recordedBy: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

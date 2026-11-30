import { Column, CreateDateColumn, Entity, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import { bigintCentavos } from '@wb-lending/core';

export type BookingRequestStatus = 'PENDING' | 'CONFIRMING' | 'REJECTED' | 'COMPLETED';

/** Frozen booking terms prepared by loan ops (maker) and checked by the supervisor (design D2). */
@Entity('booking_request')
export class BookingRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'application_id', type: 'uuid' })
  applicationId: string;

  @Column({ name: 'prepared_by', type: 'uuid' })
  preparedBy: string;

  @Column({ name: 'amount_centavos', type: 'bigint', transformer: bigintCentavos })
  amountCentavos: number;

  @Column({ name: 'tenor_months', type: 'int' })
  tenorMonths: number;

  @Column({ type: 'varchar' })
  grade: string;

  @Column({ name: 'monthly_rate_bps', type: 'int' })
  monthlyRateBps: number;

  @Column({ name: 'total_interest_centavos', type: 'bigint', transformer: bigintCentavos })
  totalInterestCentavos: number;

  @Column({ name: 'processing_fee_centavos', type: 'bigint', transformer: bigintCentavos })
  processingFeeCentavos: number;

  @Column({ name: 'total_repayable_centavos', type: 'bigint', transformer: bigintCentavos })
  totalRepayableCentavos: number;

  /** Date-only (YYYY-MM-DD), Asia/Manila. */
  @Column({ name: 'first_due_date', type: 'date' })
  firstDueDate: string;

  @Column({ type: 'varchar' })
  status: BookingRequestStatus;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError: string | null;

  /** Set while a confirm attempt is running, null otherwise. */
  @Column({ name: 'attempt_started_at', type: 'timestamptz', nullable: true })
  attemptStartedAt: Date | null;

  @Column({ name: 'checked_by', type: 'uuid', nullable: true })
  checkedBy: string | null;

  @Column({ name: 'reject_note', type: 'text', nullable: true })
  rejectNote: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity('loan_account')
export class LoanAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'application_id', type: 'uuid' })
  applicationId: string;

  @Column({ name: 'booking_request_id', type: 'uuid' })
  bookingRequestId: string;

  @Column({ name: 'account_number', type: 'varchar' })
  accountNumber: string;

  @Column({ name: 'principal_centavos', type: 'bigint', transformer: bigintCentavos })
  principalCentavos: number;

  @Column({ name: 'tenor_months', type: 'int' })
  tenorMonths: number;

  @Column({ type: 'varchar' })
  grade: string;

  @Column({ name: 'monthly_rate_bps', type: 'int' })
  monthlyRateBps: number;

  @Column({ name: 'total_interest_centavos', type: 'bigint', transformer: bigintCentavos })
  totalInterestCentavos: number;

  @Column({ name: 'processing_fee_centavos', type: 'bigint', transformer: bigintCentavos })
  processingFeeCentavos: number;

  @Column({ name: 'total_repayable_centavos', type: 'bigint', transformer: bigintCentavos })
  totalRepayableCentavos: number;

  @Column({ name: 'first_due_date', type: 'date' })
  firstDueDate: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity('installment')
export class InstallmentRow {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'loan_account_id', type: 'uuid' })
  loanAccountId: string;

  @Column({ type: 'int' })
  number: number;

  @Column({ name: 'due_date', type: 'date' })
  dueDate: string;

  @Column({ name: 'principal_centavos', type: 'bigint', transformer: bigintCentavos })
  principalCentavos: number;

  @Column({ name: 'interest_centavos', type: 'bigint', transformer: bigintCentavos })
  interestCentavos: number;

  @Column({ name: 'total_centavos', type: 'bigint', transformer: bigintCentavos })
  totalCentavos: number;

  /** Amount paid against this installment (collections C1); fully paid when it equals the total. */
  @Column({ name: 'paid_centavos', type: 'bigint', transformer: bigintCentavos, default: 0 })
  paidCentavos: number;

  /** Set to the restructure request that replaced this unpaid installment (C4); null for a live installment. */
  @Column({ name: 'superseded_by', type: 'uuid', nullable: true })
  supersededBy: string | null;
}

@Entity('disbursement')
export class DisbursementRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'loan_account_id', type: 'uuid' })
  loanAccountId: string;

  @Column({ type: 'varchar' })
  reference: string;

  @Column({ name: 'amount_centavos', type: 'bigint', transformer: bigintCentavos })
  amountCentavos: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity('idempotency_record')
export class IdempotencyRecord {
  @PrimaryColumn({ type: 'varchar' })
  key: string;

  @PrimaryColumn({ type: 'varchar' })
  endpoint: string;

  @Column({ name: 'actor_id', type: 'uuid' })
  actorId: string;

  @Column({ name: 'request_hash', type: 'varchar' })
  requestHash: string;

  @Column({ type: 'varchar' })
  state: 'IN_PROGRESS' | 'DONE';

  @Column({ name: 'status_code', type: 'int', nullable: true })
  statusCode: number | null;

  @Column({ name: 'response_body', type: 'jsonb', nullable: true })
  responseBody: unknown;

  @Column({ name: 'created_at', type: 'timestamptz', insert: false, update: false })
  createdAt: Date;

  @Column({ name: 'updated_at', type: 'timestamptz', insert: false, update: false })
  updatedAt: Date;
}

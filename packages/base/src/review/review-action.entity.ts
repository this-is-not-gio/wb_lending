import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { bigintCentavos } from '@wb-lending/core';

export type ReviewKind = 'RECOMMENDATION' | 'APPROVAL';
export type ReviewActionType = 'APPROVE' | 'DECLINE' | 'COUNTER_OFFER' | 'RETURN';

/** Append-only review trail (ADR-0001 R4): the database rejects UPDATE and DELETE. */
@Entity('review_action')
export class ReviewAction {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'application_id', type: 'uuid' })
  applicationId: string;

  @Column({ type: 'varchar' })
  kind: ReviewKind;

  @Column({ type: 'varchar' })
  action: ReviewActionType;

  @Column({ name: 'actor_id', type: 'uuid' })
  actorId: string;

  /** Recommendation reason code; null for approver actions. */
  @Column({ name: 'reason_code', type: 'varchar', nullable: true })
  reasonCode: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'amount_centavos', type: 'bigint', nullable: true, transformer: bigintCentavos })
  amountCentavos: number | null;

  @Column({ name: 'tenor_months', type: 'int', nullable: true })
  tenorMonths: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { bigintCentavos } from '@wb-lending/core';

/**
 * Append-only promise to pay on a loan account (LND-CLX-004). Not a contact, so it lives apart from
 * collection_activity. Status (OPEN/KEPT/BROKEN) is derived on read, never stored.
 */
@Entity('promise_to_pay')
export class PromiseToPay {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'loan_account_id', type: 'uuid' })
  loanAccountId: string;

  @Column({ name: 'amount_centavos', type: 'bigint', transformer: bigintCentavos })
  amountCentavos: number;

  /** YYYY-MM-DD, Asia/Manila business date. */
  @Column({ name: 'pay_by', type: 'date' })
  payBy: string;

  /** The loan's overdue amount when the promise was recorded; KEPT is measured against it. */
  @Column({ name: 'overdue_at_promise_centavos', type: 'bigint', transformer: bigintCentavos })
  overdueAtPromiseCentavos: number;

  @Column({ name: 'recorded_by', type: 'uuid' })
  recordedBy: string;

  @Column({ name: 'recorded_at', type: 'timestamptz' })
  recordedAt: Date;
}

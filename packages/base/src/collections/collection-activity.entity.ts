import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type CollectionChannel = 'SMS' | 'CALL';

/** Append-only collection event on a loan account (reminders now; manual contacts from C2). */
@Entity('collection_activity')
export class CollectionActivity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ name: 'loan_account_id', type: 'uuid' })
  loanAccountId: string;

  @Column({ type: 'varchar' })
  channel: CollectionChannel;

  @Column({ type: 'varchar', nullable: true })
  outcome: string | null;

  @Column({ type: 'text' })
  summary: string;

  @Column({ type: 'boolean', default: false })
  automated: boolean;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId: string | null;

  @Column({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;
}

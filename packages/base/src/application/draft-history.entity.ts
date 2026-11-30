import { Column, CreateDateColumn, Entity, EntityManager, PrimaryGeneratedColumn } from 'typeorm';
import { AuthUser } from '@wb-lending/core';

export const DRAFT_STATUS = 'DRAFT';

/**
 * Append-only history of a draft (ADR-0001 R7). `activity_history` belongs to applications, so drafts keep their
 * own; `draft_id` has no foreign key because the draft row is deleted when it is submitted.
 */
@Entity('draft_history')
export class DraftHistory {
  @PrimaryGeneratedColumn('identity', { type: 'bigint' })
  id: string;

  @Column({ name: 'draft_id', type: 'uuid' })
  draftId: string;

  @Column({ name: 'intake_batch_id', type: 'uuid', nullable: true })
  intakeBatchId: string | null;

  @Column({ name: 'actor_id', type: 'uuid' })
  actorId: string;

  @Column({ name: 'actor_name' })
  actorName: string;

  @Column({ name: 'actor_role', type: 'varchar' })
  actorRole: string;

  @Column()
  action: string;

  @Column({ name: 'from_status', type: 'varchar', nullable: true })
  fromStatus: string | null;

  @Column({ name: 'to_status', type: 'varchar' })
  toStatus: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

export async function recordDraftHistory(
  m: EntityManager,
  row: { draftId: string; intakeBatchId?: string | null; actor: AuthUser; action: string; from: string | null; to: string },
): Promise<void> {
  await m.insert(DraftHistory, {
    draftId: row.draftId,
    intakeBatchId: row.intakeBatchId ?? null,
    actorId: row.actor.id,
    actorName: row.actor.name,
    actorRole: row.actor.role,
    action: row.action,
    fromStatus: row.from,
    toStatus: row.to,
  });
}

import { ConflictException, ForbiddenException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import type { AuthUser } from '@wb-lending/core';
import { AdminAudit } from '../admin/admin.entities';
import type { ConfigAction, ConfigStatus } from './config-types';

/** The fields the maker-checker flow reads and writes; product and rule-set versions both have them. */
export interface MakerCheckerRow {
  status: ConfigStatus;
  authorId: string;
  reviewerId: string | null;
  reviewerName: string | null;
  reviewNote: string | null;
  submittedAt: Date | null;
  publishedAt: Date | null;
}

export type ConfigNoun = 'product' | 'rule set';

const CAPITAL = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Audit action text, e.g. "Published product", "Submitted rule set". */
export const auditAction = (verb: 'Created' | 'Edited' | 'Submitted' | 'Published' | 'Returned' | 'Discarded', noun: ConfigNoun) =>
  `${verb} ${noun}${verb === 'Created' || verb === 'Edited' ? ' draft' : ''}`;

/** Appends one row to the append-only config audit. Must run inside the caller's transaction. */
export async function auditConfig(
  m: EntityManager,
  actor: AuthUser,
  action: string,
  target: string,
  from: ConfigStatus | null,
  to: ConfigStatus,
): Promise<void> {
  if (!m.queryRunner?.isTransactionActive) throw new Error('auditConfig() must run inside a transaction');
  await m.getRepository(AdminAudit).insert({
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    target,
    fromValue: from,
    toValue: to,
  });
}

/** A version may be edited or discarded only while DRAFT; anything else is 409 (published versions are immutable). */
export function assertEditable(row: MakerCheckerRow, actor: AuthUser, label: string): void {
  if (row.status !== 'DRAFT') throw new ConflictException(`${label} is ${row.status} and cannot be changed.`);
  if (row.authorId !== actor.id) throw new ForbiddenException(`Only the author of ${label} can change it.`);
}

const TRANSITIONS: Record<ConfigAction, { from: ConfigStatus; to: ConfigStatus; verb: 'Submitted' | 'Published' | 'Returned' | 'Discarded' }> = {
  submit: { from: 'DRAFT', to: 'IN_REVIEW', verb: 'Submitted' },
  approve: { from: 'IN_REVIEW', to: 'PUBLISHED', verb: 'Published' },
  return: { from: 'IN_REVIEW', to: 'DRAFT', verb: 'Returned' },
  discard: { from: 'DRAFT', to: 'DISCARDED', verb: 'Discarded' },
};

export interface TransitionHooks {
  /** Throws (422) when the version is not valid to submit or publish. Runs after the permission checks. */
  validate?: () => Promise<void> | void;
  /** Runs inside the transaction just before a publish is saved (supersede the old version, upsert the projection). */
  beforePublish?: () => Promise<void>;
}

/**
 * The one state machine for configuration versions (products and rule sets):
 * DRAFT --submit(author)--> IN_REVIEW --approve(not author)--> PUBLISHED, IN_REVIEW --return(not author)--> DRAFT,
 * DRAFT --discard(author)--> DISCARDED. Wrong state is 409, wrong person 403. Writes the audit row in the same
 * transaction as the status change. `row` must already be locked by the caller.
 */
export async function transitionConfig<T extends MakerCheckerRow>(
  m: EntityManager,
  row: T,
  action: ConfigAction,
  actor: AuthUser,
  noun: ConfigNoun,
  target: string,
  note: string | null,
  hooks: TransitionHooks = {},
): Promise<T> {
  if (!m.queryRunner?.isTransactionActive) throw new Error('transitionConfig() must run inside a transaction');
  const t = TRANSITIONS[action];
  if (row.status !== t.from) {
    throw new ConflictException(`${CAPITAL(target)} is ${row.status}; it cannot be ${t.verb.toLowerCase()} from there.`);
  }
  const isAuthor = row.authorId === actor.id;
  if ((action === 'submit' || action === 'discard') && !isAuthor) {
    throw new ForbiddenException(`Only the author of ${target} can ${action} it.`);
  }
  if ((action === 'approve' || action === 'return') && isAuthor) {
    throw new ForbiddenException('You submitted this change; a different user must approve it.');
  }
  if (action === 'submit' || action === 'approve') await hooks.validate?.();

  const now = new Date();
  if (action === 'submit') {
    row.submittedAt = now;
    row.reviewNote = null;
  } else if (action === 'approve') {
    row.reviewerId = actor.id;
    row.reviewerName = actor.name;
    row.publishedAt = now;
    await hooks.beforePublish?.();
  } else if (action === 'return') {
    row.reviewerId = actor.id;
    row.reviewerName = actor.name;
    row.reviewNote = note;
    row.submittedAt = null;
  }
  row.status = t.to;
  const saved = await m.save(row);
  await auditConfig(m, actor, auditAction(t.verb, noun), target, t.from, t.to);
  return saved;
}

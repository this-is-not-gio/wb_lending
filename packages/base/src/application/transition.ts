import { EntityManager } from 'typeorm';
import { AuthUser } from '@wb-lending/core';
import { Application } from './application.entity';
import { ActivityHistory } from './activity-history.entity';

/**
 * The only way to change an application's status. Must be called inside a
 * transaction (`dataSource.transaction(m => transition(m, ...))`) so the status
 * update and its history row commit or roll back together (ADR-0001 R7).
 */
export async function transition(
  manager: EntityManager,
  app: Application,
  to: string,
  actor: AuthUser,
  action: string,
): Promise<Application> {
  if (!manager.queryRunner?.isTransactionActive) {
    throw new Error('transition() must run inside a transaction');
  }
  const from = app.status ?? null;
  app.status = to;
  const saved = await manager.save(Application, app);
  await recordHistory(manager, saved.id, from, to, actor, action);
  return saved;
}

export async function recordHistory(
  manager: EntityManager,
  applicationId: string,
  from: string | null,
  to: string,
  actor: AuthUser,
  action: string,
): Promise<void> {
  await manager.insert(ActivityHistory, {
    applicationId,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    fromStatus: from,
    toStatus: to,
  });
}

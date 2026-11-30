import { EntityManager } from 'typeorm';
import { recordHistory, type TransitionOptions } from '../application/transition';
import { ApplicationStatus } from '../application/application.entity';
import { DecisionRecord } from '../decisioning/decision-record.entity';
import type { DecisionResult } from '../decisioning/engine/types';
import { SYSTEM_ACTOR } from '../decisioning/system-actor';
import { AmlEscalation } from './aml-escalation.entity';

export const SANCTIONS_REASON = 'KO_SANCTIONS';
export const ESCALATION_ACTION = 'Escalated to Compliance (AML)';

/**
 * PRD F6 step 2: a sanctions decline stays declined and is handed to Compliance. Runs inside the
 * decide transaction so the decline is never left without its escalation. Insert-only.
 */
export async function escalateIfSanctioned(
  m: EntityManager,
  record: DecisionRecord,
  result: DecisionResult,
  opts?: TransitionOptions,
): Promise<AmlEscalation | null> {
  const codes = result.reasons.map((r) => r.code);
  if (result.outcome !== 'DECLINE' || !codes.includes(SANCTIONS_REASON)) return null;
  // `decide` always screens before deciding, so the snapshot carries the result the engine saw.
  const screening = result.input.screening;
  if (!screening) throw new Error('Cannot escalate a sanctions decline without its screening result.');
  const row = await m.save(AmlEscalation, {
    applicationId: record.applicationId,
    decisionRecordId: record.id,
    screening,
    reasonCodes: codes,
    ...(opts?.at ? { createdAt: opts.at } : {}),
  });
  await recordHistory(m, record.applicationId, ApplicationStatus.DECLINED, ApplicationStatus.DECLINED, SYSTEM_ACTOR, ESCALATION_ACTION, opts);
  return row;
}

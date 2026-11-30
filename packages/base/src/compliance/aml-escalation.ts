import { EntityManager } from 'typeorm';
import type { ScreeningResult } from '@wb-lending/contracts';
import { recordHistory, type TransitionOptions } from '../application/transition';
import { ApplicationStatus } from '../application/application.entity';
import { DecisionRecord } from '../decisioning/decision-record.entity';
import type { DecisionInput, DecisionResult } from '../decisioning/engine/types';
import { SYSTEM_ACTOR } from '../decisioning/system-actor';
import { AmlEscalation } from './aml-escalation.entity';

export const SANCTIONS_REASON = 'KO_SANCTIONS';
export const ESCALATION_ACTION = 'Escalated to Compliance (AML)';

/** The screening result to store: the one the engine saw, else the applicant fact from the input snapshot. */
export function screeningFor(input: DecisionInput): ScreeningResult {
  return input.screening ?? { status: 'OK', match: input.applicant.sanctionsMatch === true };
}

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
  const row = await m.save(AmlEscalation, {
    applicationId: record.applicationId,
    decisionRecordId: record.id,
    screening: screeningFor(result.input),
    reasonCodes: codes,
    ...(opts?.at ? { createdAt: opts.at } : {}),
  });
  await recordHistory(m, record.applicationId, ApplicationStatus.DECLINED, ApplicationStatus.DECLINED, SYSTEM_ACTOR, ESCALATION_ACTION, opts);
  return row;
}

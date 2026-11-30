import { EntityManager } from 'typeorm';
import type { ScreeningResult } from '@wb-lending/contracts';
import { ProblemException } from '@wb-lending/core';
import { ScreeningCheck, ScreeningStage } from './screening-check.entity';

export interface CheckActor {
  id: string;
  name: string;
}

/** Newest screening check for a case, or null for a case decided before screening checks existed. */
export function latestCheck(m: EntityManager, applicationId: string): Promise<ScreeningCheck | null> {
  return m.findOne(ScreeningCheck, { where: { applicationId }, order: { id: 'DESC' } });
}

export function insertCheck(
  m: EntityManager,
  applicationId: string,
  stage: ScreeningStage,
  result: ScreeningResult,
  actor: CheckActor | null,
  note: string | null = null,
): Promise<ScreeningCheck> {
  return m.save(ScreeningCheck, {
    applicationId,
    stage,
    status: result.status,
    match: result.status === 'OK' ? result.match : null,
    kind: result.status === 'UNAVAILABLE' ? result.kind : null,
    note,
    actorId: actor?.id ?? null,
    actorName: actor?.name ?? null,
  });
}

export function sanctionsMatchProblem(detail = 'The latest AML screening returned a sanctions match.') {
  return new ProblemException(422, '/problems/sanctions-match', detail, {
    title: 'Sanctions match',
    reason: 'SANCTIONS_MATCH',
    hint: 'Decline the case.',
  });
}

/**
 * Hold until screened (design 9). Throws 422 unless the newest check is a clear screen, or a manual clearance
 * recorded by someone other than `approverId`. A case with no check (decided before this change) passes.
 */
export async function assertScreened(m: EntityManager, applicationId: string, approverId?: string): Promise<void> {
  const last = await latestCheck(m, applicationId);
  if (!last) return;
  if (last.status === 'UNAVAILABLE') {
    throw new ProblemException(422, '/problems/screening-required', 'Approval is on hold until AML screening completes.', {
      title: 'AML screening required',
      reason: 'SCREENING_REQUIRED',
      hint: 'Re-run AML screening or record a manual clearance.',
    });
  }
  if (last.match) throw sanctionsMatchProblem();
  if (last.stage === 'MANUAL_CLEARANCE' && approverId && last.actorId === approverId) {
    throw new ProblemException(422, '/problems/same-person-clearance', 'You recorded the manual AML clearance, so you cannot approve this case.', {
      title: 'Maker-checker',
      reason: 'SAME_PERSON_CLEARANCE',
      hint: 'Another approver must approve.',
    });
  }
}

/**
 * SQL predicate on an `application a`: referred, pending-approval or committee cases whose newest screening check is
 * unavailable (design 14). Constant text, no parameters.
 */
export const AWAITING_SCREENING_SQL = `a.status IN ('REFERRED', 'PENDING_APPROVAL', 'PENDING_COMMITTEE')
  AND (SELECT sc.status FROM screening_check sc WHERE sc.application_id = a.id ORDER BY sc.id DESC LIMIT 1) = 'UNAVAILABLE'`;

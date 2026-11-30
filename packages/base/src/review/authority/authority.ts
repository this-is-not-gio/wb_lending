import { Role, type Centavos } from '@wb-lending/core';
import type { Grade } from '../../decisioning/engine/types';
import { needsCommittee } from '../committee/committee-policy';

export interface ApproverFacts {
  id: string;
  role: Role;
  approvalLimitCentavos: Centavos | null;
  allowedGrades: Grade[];
}

export type AuthorityResult =
  | { allowed: true }
  | { allowed: false; reason: 'NOT_APPROVER' | 'ABOVE_COMMITTEE_THRESHOLD' | 'ABOVE_AUTHORITY' | 'GRADE_NOT_ALLOWED'; hint: string };

const COMMITTEE_HINT = 'Route to credit committee.';

/** Approval authority by amount and grade (LND-WF-004). Enforced in the backend (ADR-0001 R3). */
export function canApprove(staff: ApproverFacts, amountCentavos: Centavos, grade: Grade): AuthorityResult {
  if (staff.role !== Role.APPROVER || staff.approvalLimitCentavos == null) {
    return { allowed: false, reason: 'NOT_APPROVER', hint: 'Only an approver can approve.' };
  }
  // The committee threshold caps every approver, whatever their configured limit (committee-threshold design 5).
  if (needsCommittee(amountCentavos)) return { allowed: false, reason: 'ABOVE_COMMITTEE_THRESHOLD', hint: COMMITTEE_HINT };
  if (amountCentavos > staff.approvalLimitCentavos) return { allowed: false, reason: 'ABOVE_AUTHORITY', hint: COMMITTEE_HINT };
  if (!staff.allowedGrades.includes(grade)) return { allowed: false, reason: 'GRADE_NOT_ALLOWED', hint: COMMITTEE_HINT };
  return { allowed: true };
}

export class MakerCheckerError extends Error {
  readonly code = 'SAME_MAKER_CHECKER';
}

/** Maker-checker (LND-WF-005, LND-CMP-011): the preparer of an action can never check it, whatever the role. */
export function assertMakerChecker(makerId: string, checkerId: string): void {
  if (makerId === checkerId) throw new MakerCheckerError('The preparer of this action cannot also check it.');
}

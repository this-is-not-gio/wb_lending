import type { CaseScreening, Role } from './types';

export interface HoldView {
  tone: 'warn' | 'danger' | 'ok';
  headline: string;
  detail: string;
  /** Re-run and manual clearance buttons (cosmetic: the API enforces role, status and state). */
  canRescreen: boolean;
  canClear: boolean;
  /** Text shown next to a disabled Approve button, or null when approval is not on hold. */
  approveBlocked: string | null;
}

const ACTORS: readonly string[] = ['LOAN_OFFICER', 'APPROVER'];
const ACTIVE: readonly string[] = ['REFERRED', 'PENDING_APPROVAL', 'PENDING_COMMITTEE'];

/** What the case page shows about AML screening (case-view "Screening hold on the case page"). Null: nothing to show. */
export function screeningHold(screening: CaseScreening | null, role: Role, status: string): HoldView | null {
  const latest = screening?.latest;
  if (!screening || !latest || !ACTIVE.includes(status)) return null;
  const canAct = ACTORS.includes(role);
  if (screening.hold === 'AWAITING_SCREENING') {
    return {
      tone: 'warn',
      headline: 'Approval is on hold until AML screening completes',
      detail: 'Screening was unavailable. Re-run it once the service is back, record a manual clearance after checking the watchlists by hand, or decline.',
      canRescreen: canAct,
      canClear: canAct,
      approveBlocked: 'Approval is on hold until AML screening completes.',
    };
  }
  if (screening.hold === 'SANCTIONS_MATCH') {
    return {
      tone: 'danger',
      headline: 'Sanctions match: approval blocked',
      detail: 'The latest AML screening returned a match. Decline the case; a match cannot be cleared by hand.',
      canRescreen: false,
      canClear: false,
      approveBlocked: 'Sanctions match: approval blocked.',
    };
  }
  if (latest.stage === 'MANUAL_CLEARANCE') {
    return {
      tone: 'ok',
      headline: `Manually cleared by ${latest.actorName ?? 'staff'}`,
      detail: latest.note ?? '',
      canRescreen: false,
      canClear: false,
      approveBlocked: null,
    };
  }
  return null;
}

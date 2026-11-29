import type { BookingWorkspace, Role, WorkspaceRow } from './types';

export interface SelectedCase {
  row: WorkspaceRow;
  list: 'ready' | 'waiting';
}

/**
 * The row shown in the detail column: `?case=` if it is in either table, else the role's default
 * (first ready row for loan ops, first waiting row for the supervisor, falling back to the other table).
 */
export function selectCase(ws: BookingWorkspace, role: Role, caseId: string | undefined): SelectedCase | null {
  const ready = ws.readyToBook.map((row) => ({ row, list: 'ready' as const }));
  const waiting = ws.waitingForChecker.map((row) => ({ row, list: 'waiting' as const }));
  const picked = caseId ? [...ready, ...waiting].find((s) => s.row.applicationId === caseId) : undefined;
  if (picked) return picked;
  const ordered = role === 'LOAN_OPS_SUPERVISOR' ? [...waiting, ...ready] : [...ready, ...waiting];
  return ordered[0] ?? null;
}

/** "2d 4h", "3h 5m", "12m", "<1m": how long a case has been in its stage. */
export function waitingTime(enteredAt: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - new Date(enteredAt).getTime()) / 60000));
  if (minutes < 1) return '<1m';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

/** Role-specific subtitle of the booking screen (prototype wording). */
export function bookingSubtitle(role: Role): string {
  return role === 'LOAN_OPS_SUPERVISOR'
    ? 'Check bookings submitted by loan operations. Core creates the loan only after your approval.'
    : 'Approved loans ready to be created in core banking. A loan operations supervisor checks every booking.';
}

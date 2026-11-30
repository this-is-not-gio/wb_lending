import type { Role } from './types';

/** Who acts on a case at each status. Cosmetic only: the API enforces roles, authority and maker-checker. */
const ACTOR: Record<string, { role: Role; label: string } | null> = {
  REFERRED: { role: 'LOAN_OFFICER', label: 'a loan officer' },
  INFO_REQUESTED: { role: 'LOAN_OFFICER', label: 'a loan officer' },
  APPROVED: { role: 'APPROVER', label: 'an approver' },
  PENDING_APPROVAL: { role: 'APPROVER', label: 'an approver' },
  PENDING_COMMITTEE: { role: 'APPROVER', label: 'the credit committee' },
  SIGNED: { role: 'LOAN_OPS', label: 'loan operations' },
  PENDING_CHECKER: { role: 'LOAN_OPS_SUPERVISOR', label: 'a loan operations supervisor' },
};

export function canAct(role: Role, status: string): boolean {
  return ACTOR[status]?.role === role;
}

/** Sentence naming who acts next, or a closed/pending message when nobody does. */
export function nextActorText(status: string): string {
  const actor = ACTOR[status];
  if (actor) return `${actor.label.charAt(0).toUpperCase()}${actor.label.slice(1)} acts next.`;
  if (status === 'SUBMITTED') return 'The automated decision runs next.';
  if (status === 'OFFER_SENT') return 'The borrower acts next: accept or decline the offer.';
  if (status === 'OFFER_ACCEPTED') return 'The borrower acts next: sign the agreement.';
  return 'This case is closed.';
}

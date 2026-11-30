import { formatCentavos } from '@/lib/money';
import { REASON_LABELS } from '@/lib/review';
import type { ReviewAction, Role } from '@/lib/types';

const SENT_FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' };
const ACTION_LABEL: Record<string, string> = { APPROVE: 'Approve', DECLINE: 'Decline', COUNTER_OFFER: 'Counter offer', RETURN: 'Returned to the loan officer' };

/**
 * The latest review step, shown in the Next action card to every role. Read only.
 * A recommendation waiting for an approver (PENDING_APPROVAL), or the approver's return of the case (REFERRED).
 */
export function ReviewCallout({ review, role }: { review: ReviewAction; role: Role }) {
  const { kind, action, amountCentavos, tenorMonths, reasonCode, note, actorName, createdAt } = review;
  const isReturn = kind === 'APPROVAL';
  const title = isReturn ? 'Returned by the approver' : role === 'LOAN_OFFICER' ? 'Recommendation sent' : 'Loan officer’s recommendation';
  const footer = isReturn ? 'Review it again and send a new recommendation.' : role === 'APPROVER' ? 'Your decision is needed.' : 'Waiting for an approver to decide.';
  return (
    <div role="status" className="overflow-hidden rounded-lg border border-neutral-200 bg-white text-sm text-neutral-900">
      <div className="flex items-start justify-between gap-3 border-b border-neutral-200 bg-neutral-100 px-4 py-3">
        <div>
          <p className="font-semibold">{title}</p>
          <p className="mt-0.5 text-xs text-neutral-500">
            {isReturn ? 'Returned' : 'Sent'} {new Date(createdAt).toLocaleString('en-PH', SENT_FORMAT)}
            {actorName ? ` by ${actorName}` : ''}
          </p>
        </div>
        {!isReturn && (
          <span className="shrink-0 rounded-full border border-neutral-300 bg-white px-2.5 py-0.5 text-xs font-medium">{ACTION_LABEL[action] ?? action}</span>
        )}
      </div>
      <div className="space-y-2 px-4 py-3">
        {!isReturn && action === 'COUNTER_OFFER' && amountCentavos != null && tenorMonths != null && (
          <p className="text-base font-semibold tabular-nums">
            {formatCentavos(amountCentavos)} <span className="text-sm font-normal text-neutral-500">over {tenorMonths} months</span>
          </p>
        )}
        {reasonCode && (
          <p className="text-xs">
            <span className="text-neutral-500">Reason · </span>
            {REASON_LABELS[reasonCode] ?? reasonCode}
          </p>
        )}
        {note && <blockquote className="border-l-2 border-neutral-300 pl-3 italic">“{note}”</blockquote>}
        <p className="text-xs text-neutral-500">{footer}</p>
      </div>
    </div>
  );
}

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
    <div role="status" className="rounded-md border border-info/30 bg-info-bg p-4 text-sm text-info">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-xs">
        {isReturn ? 'Returned' : 'Sent'} {new Date(createdAt).toLocaleString('en-PH', SENT_FORMAT)}
        {actorName ? ` by ${actorName}` : ''}
      </p>
      {!isReturn && (
        <p className="mt-2">
          {ACTION_LABEL[action] ?? action}
          {action === 'COUNTER_OFFER' && amountCentavos != null && tenorMonths != null && <> · {formatCentavos(amountCentavos)} over {tenorMonths} months</>}
        </p>
      )}
      {reasonCode && <p className="mt-1 text-xs">{REASON_LABELS[reasonCode] ?? reasonCode}</p>}
      {note && <p className="mt-1">“{note}”</p>}
      <p className="mt-2 text-xs">{footer}</p>
    </div>
  );
}

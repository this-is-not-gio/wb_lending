import { formatCentavos } from '@/lib/money';
import { REASON_LABELS } from '@/lib/review';
import type { ReviewAction } from '@/lib/types';

const SENT_FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' };
const ACTION_LABEL: Record<string, string> = { APPROVE: 'Approve', DECLINE: 'Decline', COUNTER_OFFER: 'Counter offer' };

/** What the loan officer recommended, shown while the case waits for an approver. Read only: the officer has nothing more to do. */
export function RecommendationSent({ recommendation }: { recommendation: ReviewAction }) {
  const { action, amountCentavos, tenorMonths, reasonCode, note, actorName, createdAt } = recommendation;
  return (
    <div role="status" className="rounded-md border border-info/30 bg-info-bg p-4 text-sm text-info">
      <p className="font-semibold">Recommendation sent</p>
      <p className="mt-1 text-xs">
        Sent {new Date(createdAt).toLocaleString('en-PH', SENT_FORMAT)}
        {actorName ? ` by ${actorName}` : ''}
      </p>
      <p className="mt-2">
        {ACTION_LABEL[action] ?? action}
        {action === 'COUNTER_OFFER' && amountCentavos != null && tenorMonths != null && <> · {formatCentavos(amountCentavos)} over {tenorMonths} months</>}
      </p>
      {reasonCode && <p className="mt-1 text-xs">{REASON_LABELS[reasonCode] ?? reasonCode}</p>}
      {note && <p className="mt-1">“{note}”</p>}
      <p className="mt-2 text-xs">Waiting for an approver to decide.</p>
    </div>
  );
}

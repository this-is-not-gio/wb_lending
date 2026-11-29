import { CaseCard, KeyValues } from '@/components/case/case-card';
import { formatCentavos } from '@/lib/money';
import { REASON_LABELS } from '@/lib/review';
import type { ApprovedTerms, ReviewAction } from '@/lib/types';

const KIND_LABEL: Record<string, string> = { RECOMMENDATION: 'Recommendation', APPROVAL: 'Approver action' };

/** Read-only part of the old Review panel: approved terms and the review trail. Hidden when empty. */
export function ReviewHistoryCard({ actions, approvedTerms }: { actions: ReviewAction[]; approvedTerms: ApprovedTerms | null }) {
  if (actions.length === 0 && !approvedTerms) return null;
  return (
    <CaseCard title="Review">
      <div className="space-y-5">
        {approvedTerms && (
          <KeyValues items={[
            ['Approved amount', formatCentavos(approvedTerms.amount)],
            ['Approved tenor', `${approvedTerms.tenorMonths} months`],
            ['Grade', approvedTerms.grade],
            ['Monthly payment', formatCentavos(approvedTerms.monthlyPaymentCentavos)],
          ]} />
        )}
        {actions.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Review trail</h3>
            <ol className="mt-1 space-y-2 text-sm">
              {actions.map((a) => (
                <li key={a.id}>
                  <span className="font-medium">{KIND_LABEL[a.kind] ?? a.kind}: {a.action.replace(/_/g, ' ')}</span>
                  {a.amountCentavos != null && a.tenorMonths != null && (
                    <span> · {formatCentavos(a.amountCentavos)} over {a.tenorMonths} months</span>
                  )}
                  <div className="text-xs text-muted-foreground">
                    {a.actorName ?? 'Unknown'} · {new Date(a.createdAt).toLocaleString('en-PH')}
                    {a.reasonCode && <> · {REASON_LABELS[a.reasonCode] ?? a.reasonCode}</>}
                  </div>
                  {a.note && <div className="text-xs text-muted-foreground">“{a.note}”</div>}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </CaseCard>
  );
}

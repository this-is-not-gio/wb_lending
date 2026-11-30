import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { CaseCard, KeyValues } from '@/components/case/case-card';
import { GradeTile } from '@/components/case/grade-tile';
import { NO_SCORE_TEXT, liveRecommendation, recommendedTerms } from '@/lib/committee';
import { formatCentavos } from '@/lib/money';
import { REASON_LABELS, previewMonthlyPayment } from '@/lib/review';
import type { ApplicationDetail } from '@/lib/types';

const ACTION_LABEL: Record<string, string> = { APPROVE: 'Approve', DECLINE: 'Decline', COUNTER_OFFER: 'Counter-offer' };

/** The committee pack of the selected case: request, repayment, score and grade, triggers, recommendation, routing note. */
export function CommitteePackCard({ detail }: { detail: ApplicationDetail }) {
  const { application: a, applicant, decision, committee } = detail;
  const terms = recommendedTerms(detail);
  const rec = liveRecommendation(detail.reviewActions);
  // A case with no grade is priced at grade E if the committee approves it.
  const monthly = previewMonthlyPayment(terms.amount, terms.tenorMonths, decision?.grade ?? 'E');
  const reasons = new Map((decision?.reasons ?? []).map((r) => [r.code, r.staff]));
  const triggers = decision?.triggers ?? [];

  return (
    <CaseCard
      title="Committee pack"
      tag={`${a.reference} · ${applicant.fullName}`}
      footer={
        <div className="flex justify-end">
          <Button asChild variant="outline" size="sm">
            <Link href={`/cases/${a.id}`}>Open case</Link>
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <KeyValues
          single
          items={[
            ['Requested', `${formatCentavos(a.amount)} over ${a.tenorMonths} months`],
            ['Recommended', `${formatCentavos(terms.amount)} over ${terms.tenorMonths} months`],
            [
              'Monthly repayment',
              monthly === null ? '—' : `${formatCentavos(monthly)}${decision?.grade ? '' : ' (at grade E)'}`,
            ],
          ]}
        />

        <div className="flex items-center gap-3">
          {decision?.score != null ? (
            <>
              <span className="text-3xl font-extrabold tabular-nums" data-testid="pack-score">{decision.score}</span>
              <GradeTile grade={decision.grade} className="size-10 text-xl" />
            </>
          ) : (
            <p className="text-sm font-semibold" data-testid="pack-score">{NO_SCORE_TEXT}</p>
          )}
        </div>

        <div>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Triggers</h3>
          {triggers.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">None recorded.</p>
          ) : (
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
              {triggers.map((t) => <li key={t}>{reasons.get(t) ?? t}</li>)}
            </ul>
          )}
        </div>

        {rec && (
          <div>
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Officer recommendation</h3>
            <p className="mt-1 text-sm">
              <span className="font-medium">{ACTION_LABEL[rec.action] ?? rec.action}</span>
              {rec.amountCentavos != null && (
                <span data-testid="pack-recommended-terms"> · {formatCentavos(rec.amountCentavos)}{rec.tenorMonths != null && <> over {rec.tenorMonths} months</>}</span>
              )}
              {rec.reasonCode && <> · {REASON_LABELS[rec.reasonCode] ?? rec.reasonCode}</>}
            </p>
            <p className="text-xs text-muted-foreground">{rec.actorName ?? 'Unknown'}{rec.note && <> · “{rec.note}”</>}</p>
          </div>
        )}

        {committee && (
          <div>
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Routing note</h3>
            <p className="mt-1 text-sm">“{committee.note}”</p>
            <p className="text-xs text-muted-foreground">
              {committee.routedBy.name} · {new Date(committee.routedAt).toLocaleString('en-PH')}
            </p>
          </div>
        )}
      </div>
    </CaseCard>
  );
}

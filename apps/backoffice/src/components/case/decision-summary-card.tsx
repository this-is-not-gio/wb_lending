import { CaseCard } from '@/components/case/case-card';
import { GradeTile } from '@/components/case/grade-tile';
import { OutcomeBanner } from '@/components/case/outcome-banner';
import { Mono } from '@/components/typography';
import { Badge } from '@/components/ui/badge';
import {
  APPROVE_FROM, DECLINE_BELOW, SCORE_MAX, SCORE_MIN, formatBasisPoints, notScoredReason, scorePosition,
} from '@/lib/decision';
import type { DecisionRecord } from '@/lib/types';

function ScoreScale({ score }: { score: number }) {
  const decline = scorePosition(DECLINE_BELOW);
  const approve = scorePosition(APPROVE_FROM);
  return (
    <div className="space-y-1">
      <div className="relative h-2 w-full overflow-visible rounded-full" role="img" aria-label={`Score ${score} on a ${SCORE_MIN} to ${SCORE_MAX} scale`}>
        <div className="absolute inset-y-0 left-0 rounded-l-full bg-danger/40" style={{ width: `${decline}%` }} />
        <div className="absolute inset-y-0 bg-warning/40" style={{ left: `${decline}%`, width: `${approve - decline}%` }} />
        <div className="absolute inset-y-0 right-0 rounded-r-full bg-success/40" style={{ left: `${approve}%` }} />
        <div className="absolute -top-1 h-4 w-1 -translate-x-1/2 rounded bg-primary" style={{ left: `${scorePosition(score)}%` }} data-testid="score-marker" />
      </div>
      <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
        <span>{SCORE_MIN}</span><span>{SCORE_MAX}</span>
      </div>
    </div>
  );
}

export function DecisionSummaryCard({ decision }: { decision: DecisionRecord | null }) {
  if (!decision) {
    return (
      <CaseCard title="Decision summary">
        <p className="text-sm text-muted-foreground">No decision yet</p>
      </CaseCard>
    );
  }
  return (
    <CaseCard title="Decision summary" tag={<Mono>{decision.id}</Mono>}>
      <div className="space-y-5">
        <OutcomeBanner decision={decision} />
        <div className="flex items-center gap-4">
          {decision.score !== null ? (
            <>
              <span className="text-5xl font-extrabold tracking-tight tabular-nums" data-testid="score">{decision.score}</span>
              <GradeTile grade={decision.grade} />
            </>
          ) : (
            <div>
              <p className="text-2xl font-extrabold">Not scored</p>
              <p className="text-sm text-muted-foreground">{notScoredReason(decision)}</p>
            </div>
          )}
        </div>
        {decision.score !== null && (
          <>
            <ScoreScale score={decision.score} />
            <p className="text-xs text-muted-foreground">
              Bands from rule set {decision.ruleSetVersion}: decline below {DECLINE_BELOW} · refer {DECLINE_BELOW}–{APPROVE_FROM - 1} · approve {APPROVE_FROM}+
            </p>
          </>
        )}
        <dl className="flex flex-wrap justify-between gap-x-8 gap-y-3 border-y border-hairline py-3">
          {([
            ['Probability of default', formatBasisPoints(decision.probabilityOfDefaultBp)],
            ['Debt-to-income', formatBasisPoints(decision.dtiBasisPoints)],
            ['Scorecard', decision.scorecardVersion],
            ['Rule set', decision.ruleSetVersion],
          ] as [string, string | null][]).map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-sm font-semibold tabular-nums">{value ?? '—'}</dd>
            </div>
          ))}
        </dl>
        <div className="space-y-2">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Top reasons</h3>
          <div className="flex flex-wrap gap-2">
            {decision.reasons.length === 0 ? (
              <Badge variant="outline" className="border-transparent bg-success-bg text-success">+ All policy rules passed</Badge>
            ) : (
              decision.reasons.map((r) => (
                <Badge key={r.code} variant="outline" title={r.code} className="h-auto border-transparent bg-danger-bg whitespace-normal text-danger">
                  − {r.staff}
                </Badge>
              ))
            )}
          </div>
        </div>
      </div>
    </CaseCard>
  );
}

import { Card, Facts } from '@/components/legacy';
import { formatBasisPoints, formatProbabilityOfDefault, formatRuleThreshold, formatRuleValue, ruleLabel } from '@/lib/decision';
import type { DecisionRecord } from '@/lib/types';

const OUTCOME_STYLE: Record<string, string> = {
  APPROVE: 'text-emerald-700',
  REFER: 'text-amber-800',
  DECLINE: 'text-red-700',
};

export function DecisionPanel({ decision }: { decision: DecisionRecord | null }) {
  if (!decision) {
    return (
      <Card title="Automated decision">
        <p className="text-sm text-slate-500">No decision yet</p>
      </Card>
    );
  }
  return (
    <Card title="Automated decision">
      <div className="space-y-5">
        <Facts items={[
          ['Outcome', <span key="o" className={`font-semibold ${OUTCOME_STYLE[decision.outcome] ?? ''}`}>{decision.outcome}</span>],
          ['Score', decision.score ?? 'No score'],
          ['Grade', decision.grade ?? '—'],
          ['Probability of default', formatProbabilityOfDefault(decision.probabilityOfDefaultBp)],
          ['Debt-to-income', formatBasisPoints(decision.dtiBasisPoints)],
          ['Decision record', decision.id],
        ]} />

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reasons</h3>
          {decision.reasons.length === 0 ? (
            <p className="mt-1 text-sm text-slate-600">No reasons: all rules passed and the score is in the approve band.</p>
          ) : (
            <ul className="mt-1 space-y-1 text-sm">
              {decision.reasons.map((r) => (
                <li key={r.code}><span className="font-mono text-xs text-slate-500">{r.code}</span> — {r.staff}</li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Triggers</h3>
          <p className="mt-1 text-sm">{decision.triggers.length ? decision.triggers.join(', ') : 'None'}</p>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Rule results</h3>
          <div className="mt-1 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="py-1 pr-4 font-medium">Rule</th><th className="py-1 pr-4 font-medium">Type</th><th className="py-1 pr-4 font-medium">Result</th><th className="py-1 pr-4 font-medium">Value</th><th className="py-1 font-medium">Threshold</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {decision.ruleResults.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1.5 pr-4">{ruleLabel(r.id)}</td>
                    <td className="py-1.5 pr-4 text-slate-500">{r.type === 'KNOCKOUT' ? 'Knockout' : 'Referral'}</td>
                    <td className={`py-1.5 pr-4 font-medium ${r.passed ? 'text-emerald-700' : 'text-red-700'}`}>{r.passed ? 'Passed' : 'Failed'}</td>
                    <td className="py-1.5 pr-4 tabular-nums">{formatRuleValue(r)}</td>
                    <td className="py-1.5 tabular-nums text-slate-600">{formatRuleThreshold(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          Rule set {decision.ruleSetVersion} · Scorecard {decision.scorecardVersion} · Product config {decision.productConfigVersion}
        </p>
      </div>
    </Card>
  );
}

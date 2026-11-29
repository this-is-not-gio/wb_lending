import { Check, Info, X } from 'lucide-react';
import { CaseCard } from '@/components/case/case-card';
import { formatRuleThreshold, formatRuleValue, ruleLabel } from '@/lib/decision';
import type { DecisionRecord, RuleResult } from '@/lib/types';
import { cn } from '@/lib/utils';

function RuleIcon({ rule }: { rule: RuleResult }) {
  if (rule.passed) return <span data-icon="passed" aria-label="Passed" className="inline-flex size-6 items-center justify-center rounded-full bg-success-bg text-success"><Check className="size-3.5" /></span>;
  if (rule.type === 'KNOCKOUT') return <span data-icon="failed-knockout" aria-label="Failed knockout" className="inline-flex size-6 items-center justify-center rounded-full bg-danger-bg text-danger"><X className="size-3.5" /></span>;
  return <span data-icon="failed-referral" aria-label="Failed referral trigger" className="inline-flex size-6 items-center justify-center rounded-full bg-warning-bg text-warning"><Info className="size-3.5" /></span>;
}

export function RuleResultsCard({ decision }: { decision: DecisionRecord | null }) {
  if (!decision) return null;
  return (
    <CaseCard title="Policy rule results" tag={`Rule set ${decision.ruleSetVersion}`}>
      <ul className="divide-y divide-hairline">
        {decision.ruleResults.map((r) => (
          <li key={r.id} data-rule={r.id} className="flex items-center gap-3 py-2 text-sm">
            <RuleIcon rule={r} />
            <span className="flex-1 font-medium">
              {ruleLabel(r.id)}
              <span className="ml-2 text-xs font-normal text-muted-foreground">{r.type === 'KNOCKOUT' ? 'Knockout' : 'Referral trigger'}</span>
            </span>
            <span className={cn('text-right tabular-nums', r.passed ? 'text-muted-foreground' : 'font-medium')}>
              {formatRuleValue(r)} <span className="text-muted-foreground">vs {formatRuleThreshold(r)}</span>
            </span>
          </li>
        ))}
      </ul>
    </CaseCard>
  );
}

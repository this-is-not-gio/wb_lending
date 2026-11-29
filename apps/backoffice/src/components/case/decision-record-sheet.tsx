'use client';
import { FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatBasisPoints, formatRecordValue } from '@/lib/decision';
import type { DecisionRecord } from '@/lib/types';

type Row = [string, string];

function Section({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <section className="space-y-1">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      <dl className="font-mono text-xs">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-2 border-b border-hairline py-1 last:border-0">
            <dt className="w-52 shrink-0 text-muted-foreground">{k}</dt>
            <dd className="min-w-0 break-words">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function flatten(prefix: string, value: unknown): Row[] {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.entries(value).flatMap(([k, v]) => flatten(prefix ? `${prefix}.${k}` : k, v));
  }
  const key = prefix.split('.').pop() ?? prefix;
  return [[prefix, formatRecordValue(key, value)]];
}

/** Decision record button and side sheet. Shows every stored field of the immutable record. */
export function DecisionRecordSheet({ decision }: { decision: DecisionRecord | null }) {
  if (!decision) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0}>
            <Button type="button" variant="outline" size="icon" aria-label="Decision record" disabled>
              <FileText />
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>No decision has been recorded yet.</TooltipContent>
      </Tooltip>
    );
  }
  const summary: Row[] = [
    ['decision_id', decision.id],
    ['outcome', decision.outcome],
    ['score', formatRecordValue('score', decision.score)],
    ['grade', formatRecordValue('grade', decision.grade)],
    ['probability_of_default', `${formatBasisPoints(decision.probabilityOfDefaultBp)} [${decision.probabilityOfDefaultBp ?? '—'} bp]`],
    ['dti', `${formatBasisPoints(decision.dtiBasisPoints)} [${decision.dtiBasisPoints ?? '—'} bp]`],
    ['rule_set', decision.ruleSetVersion],
    ['scorecard', decision.scorecardVersion],
    ['product_config_version', decision.productConfigVersion],
    ['recorded_at', decision.createdAt],
  ];
  const rules: Row[] = decision.ruleResults.map((r) => [r.id, r.passed ? 'pass' : 'fail']);
  const reasons: Row[] = decision.reasons.map((r) => [r.code, r.staff]);
  return (
    <Sheet>
      <Tooltip>
        <TooltipTrigger asChild>
          <SheetTrigger asChild>
            <Button type="button" variant="outline" size="icon" aria-label="Decision record">
              <FileText />
            </Button>
          </SheetTrigger>
        </TooltipTrigger>
        <TooltipContent>Decision record</TooltipContent>
      </Tooltip>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Decision record · {decision.id}</SheetTitle>
          <SheetDescription>
            Immutable. Every input, version and outcome is stored so the decision can be reproduced.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-5 px-4 pb-6">
          <Section title="Record" rows={summary} />
          <Section title="Rule results" rows={rules.length ? rules : [['rules', 'None']]} />
          <Section title="Reason codes" rows={reasons.length ? reasons : [['reasons', 'None']]} />
          <Section title="Triggers" rows={[['triggers', decision.triggers.length ? decision.triggers.join(', ') : 'None']]} />
          <Section title="Input snapshot" rows={flatten('', decision.inputSnapshot)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

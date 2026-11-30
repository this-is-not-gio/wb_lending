import { Check, Minus, X } from 'lucide-react';
import { stageTrack, type StageMark, type StageState } from '@/lib/stages';
import type { HistoryEntry } from '@/lib/types';
import { cn } from '@/lib/utils';

const DOT: Record<StageState, string> = {
  done: 'bg-secondary text-foreground',
  current: 'bg-ink-900 text-white',
  skipped: 'border border-dashed border-border bg-card text-muted-foreground',
  todo: 'border border-hairline bg-card text-muted-foreground',
};

const DESCRIPTION: Record<StageMark['label'], string> = {
  Submitted: 'Application received',
  Decision: 'Rules and scorecard run',
  Review: 'Officer reviews referral',
  Approval: 'Authority signs off',
  Offer: 'Borrower accepts and signs',
  Booking: 'Loan booked in core',
  'Pending checker': 'Second person confirms',
  Disbursed: 'Funds released',
};

/** Lifecycle stepper: each step is a column (dot, label, short description); done / current / skipped / not reached, with a Declined stop. */
export function StageTracker({ status, history }: { status: string; history: Pick<HistoryEntry, 'toStatus'>[] }) {
  const { stages, stop } = stageTrack(status, history);
  return (
    <nav aria-label="Case stages" className="overflow-x-auto">
      <ol className="flex min-w-max">
        {stages.map((s, i) => (
          <li key={s.label} data-stage={s.label} data-state={s.state} className="relative flex min-w-[132px] flex-1 flex-col items-center gap-1.5 px-2 text-center">
            {i > 0 && (
              <span aria-hidden className={cn('absolute right-1/2 top-3 h-px w-full', s.state === 'todo' || s.state === 'skipped' ? 'bg-border' : 'bg-ink-900/30')} />
            )}
            <span className={cn('relative inline-flex size-6 items-center justify-center rounded-full text-xs font-bold', DOT[s.state])}>
              {s.state === 'done' ? <Check aria-hidden className="size-3.5" strokeWidth={3} /> : s.state === 'skipped' ? <Minus aria-hidden className="size-3.5" /> : i + 1}
            </span>
            <span className={cn('text-xs font-bold', s.state === 'todo' || s.state === 'skipped' ? 'text-muted-foreground' : 'text-foreground', s.state === 'skipped' && 'line-through')}>
              {s.label}
              {s.state === 'skipped' && <span className="sr-only"> (skipped)</span>}
              {s.state === 'current' && <span className="sr-only"> (current)</span>}
            </span>
            <span className="text-xs text-muted-foreground">{s.state === 'skipped' ? 'Not needed, auto-approved' : DESCRIPTION[s.label]}</span>
          </li>
        ))}
        {stop && (
          <li data-stage={stop} data-state="stop" className="relative flex min-w-[132px] flex-1 flex-col items-center gap-1.5 px-2 text-center">
            <span aria-hidden className="absolute right-1/2 top-3 h-px w-full bg-danger/40" />
            <span className="relative inline-flex size-6 items-center justify-center rounded-full bg-danger/10 text-danger">
              <X aria-hidden className="size-3.5" strokeWidth={3} />
            </span>
            <span className="text-xs font-bold text-danger">{stop}</span>
            <span className="text-xs text-muted-foreground">Application closed</span>
          </li>
        )}
      </ol>
    </nav>
  );
}

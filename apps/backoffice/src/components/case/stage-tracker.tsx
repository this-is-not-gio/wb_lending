import { Check, Minus, X } from 'lucide-react';
import { stageTrack, type StageState } from '@/lib/stages';
import type { HistoryEntry } from '@/lib/types';
import { cn } from '@/lib/utils';

const DOT: Record<StageState, string> = {
  done: 'bg-success text-white',
  current: 'bg-gold-500 text-ink-900 ring-4 ring-gold-500/25',
  skipped: 'bg-secondary text-muted-foreground',
  todo: 'border border-border bg-card text-muted-foreground',
};

/** Lifecycle tracker: done / current / skipped / not reached, with a Declined stop marker. */
export function StageTracker({ status, history }: { status: string; history: Pick<HistoryEntry, 'toStatus'>[] }) {
  const { stages, stop } = stageTrack(status, history);
  return (
    <nav aria-label="Case stages" className="overflow-x-auto rounded-xl border bg-card px-4 py-3">
      <ol className="flex min-w-max items-center gap-2 text-sm">
        {stages.map((s, i) => (
          <li key={s.label} data-stage={s.label} data-state={s.state} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden className="h-px w-6 bg-border" />}
            <span className={cn('inline-flex size-6 items-center justify-center rounded-full text-xs font-bold', DOT[s.state])}>
              {s.state === 'done' ? <Check className="size-3.5" /> : s.state === 'skipped' ? <Minus className="size-3.5" /> : i + 1}
            </span>
            <span className={cn(s.state === 'current' ? 'font-semibold' : 'text-muted-foreground', s.state === 'skipped' && 'line-through')}>
              {s.label}
              {s.state === 'skipped' && <span className="sr-only"> (skipped)</span>}
              {s.state === 'current' && <span className="sr-only"> (current)</span>}
            </span>
          </li>
        ))}
        {stop && (
          <li data-stage={stop} data-state="stop" className="flex items-center gap-2">
            <span aria-hidden className="h-px w-6 bg-border" />
            <span className="inline-flex size-6 items-center justify-center rounded-full bg-danger text-white"><X className="size-3.5" /></span>
            <span className="font-semibold text-danger">{stop}</span>
          </li>
        )}
      </ol>
    </nav>
  );
}

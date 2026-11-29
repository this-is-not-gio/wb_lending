import { CaseCard } from '@/components/case/case-card';
import type { HistoryEntry } from '@/lib/types';

/** Newest first: who · what, role and status change, time. */
export function ActivityCard({ history }: { history: HistoryEntry[] }) {
  const items = [...history].sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  return (
    <CaseCard title="Activity history">
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No activity recorded.</p>
      ) : (
        <ol className="relative space-y-5 border-l pl-5">
          {items.map((h, i) => (
            <li key={i} data-testid="activity-item" className="relative">
              <span className="absolute -left-[25px] top-1 size-2.5 rounded-full bg-gold-500" />
              <p className="text-sm"><strong className="font-semibold">{h.actorName}</strong> · {h.action.replace(/_/g, ' ')}</p>
              <p className="text-xs text-muted-foreground">
                {h.actorRole.replace(/_/g, ' ')} · {h.fromStatus ?? '—'} → {h.toStatus ?? '—'}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{new Date(h.createdAt).toLocaleString('en-PH')}</p>
            </li>
          ))}
        </ol>
      )}
    </CaseCard>
  );
}

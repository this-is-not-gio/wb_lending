import { CaseCard } from '@/components/case/case-card';
import { activityMessage, statusChange } from '@/lib/activity-message';
import type { HistoryEntry } from '@/lib/types';

const whenFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' };

function roleLabel(role: string): string {
  const text = role.replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Newest first: a plain sentence ("Maria approved the application"), then role, status change and time. */
export function ActivityCard({ history }: { history: HistoryEntry[] }) {
  const items = [...history].sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  return (
    <CaseCard title="Activity history">
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No activity recorded.</p>
      ) : (
        <ol className="relative space-y-5 border-l border-hairline pl-5">
          {items.map((h, i) => {
            const change = statusChange(h);
            return (
              <li key={i} data-testid="activity-item" className="relative">
                <span className="absolute -left-[25px] top-1 size-2.5 rounded-full bg-ink-900" />
                <p className="text-sm"><strong className="font-semibold">{h.actorName}</strong> {activityMessage(h.action)}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {[roleLabel(h.actorRole), change, new Date(h.createdAt).toLocaleString('en-PH', whenFormat)].filter(Boolean).join(' · ')}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </CaseCard>
  );
}

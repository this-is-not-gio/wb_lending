import Link from 'next/link';
import type { QueueTab } from '@/lib/queues';
import { cn } from '@/lib/utils';

const LABELS: Record<QueueTab, string> = { mine: 'My queue', open: 'All open', closed: 'Closed', all: 'All' };

/** Server-rendered tabs: plain links to `?tab=`, with the count in a small mono pill. */
export function QueueTabs({ active, counts }: { active: QueueTab; counts: Record<QueueTab, number> }) {
  return (
    <nav aria-label="Queues" className="flex flex-wrap gap-1 border-b">
      {(Object.keys(LABELS) as QueueTab[]).map((tab) => {
        const isActive = tab === active;
        return (
          <Link
            key={tab}
            href={`?tab=${tab}`}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              '-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
              isActive ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {LABELS[tab]}
            <span
              className={cn(
                'rounded-full px-2 py-0.5 font-mono text-xs tabular-nums',
                isActive ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground',
              )}
            >
              {counts[tab]}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

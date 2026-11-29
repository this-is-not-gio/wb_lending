import Link from 'next/link';
import type { QueueTab } from '@/lib/queues';
import { cn } from '@/lib/utils';

const LABELS: Record<QueueTab, string> = { mine: 'My queue', open: 'All open', closed: 'Closed', all: 'All' };

/** Server-rendered segmented tabs: plain links to `?tab=`, with the count in a small mono pill. */
export function QueueTabs({ active, counts }: { active: QueueTab; counts: Record<QueueTab, number> }) {
  return (
    <nav aria-label="Queues" className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-muted p-1">
      {(Object.keys(LABELS) as QueueTab[]).map((tab) => {
        const isActive = tab === active;
        return (
          <Link
            key={tab}
            href={`?tab=${tab}`}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50',
              isActive ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {LABELS[tab]}
            <span
              className={cn(
                'rounded-full px-2 py-0.5 font-mono text-xs tabular-nums',
                isActive ? 'bg-primary text-primary-foreground' : 'bg-background/70 text-muted-foreground',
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

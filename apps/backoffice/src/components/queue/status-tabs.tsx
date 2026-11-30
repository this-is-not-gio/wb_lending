import Link from 'next/link';
import { cn } from '@/lib/utils';

export interface StatusTab { key: string; label: string; count: number; href: string }

/** Server-rendered segmented tabs in the work-queue style: plain links, the count in a small mono pill. */
export function StatusTabs({ label, tabs, active }: { label: string; tabs: StatusTab[]; active: string }) {
  return (
    <nav aria-label={label} className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-muted p-1">
      {tabs.map((t) => {
        const isActive = t.key === active;
        return (
          <Link
            key={t.key}
            href={t.href}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50',
              isActive ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
            <span className={cn('rounded-full px-2 py-0.5 font-mono text-xs tabular-nums', isActive ? 'bg-primary text-primary-foreground' : 'bg-background/70 text-muted-foreground')}>
              {t.count}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

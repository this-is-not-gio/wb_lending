import type { ReactNode } from 'react';
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** Shared card frame for the case page: title, optional right-side tag, body. Each card restyles on its own. */
export function CaseCard({
  title,
  tag,
  children,
  className,
  flush = false,
  footer,
}: {
  title: string;
  tag?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Removes the body's horizontal padding so tables and lists run edge to edge. */
  flush?: boolean;
  /** Optional row under the body, set off by a rule (e.g. secondary actions). */
  footer?: ReactNode;
}) {
  return (
    <Card className={cn('gap-4 py-5', className)}>
      <CardHeader className="gap-0 border-b border-border [.border-b]:pb-5">
        <CardTitle className="text-sm font-bold text-ink-900">{title}</CardTitle>
        {tag && <CardAction className="text-xs leading-none text-muted-foreground">{tag}</CardAction>}
      </CardHeader>
      <CardContent className={cn(flush && 'px-0')}>{children}</CardContent>
      {footer && <CardFooter className="flex-wrap justify-between gap-2 border-t border-border [.border-t]:pt-4">{footer}</CardFooter>}
    </Card>
  );
}

/** Label / value list used inside cards. */
export function KeyValues({ items, single = false }: { items: [string, ReactNode][]; single?: boolean }) {
  return (
    <dl className={cn('grid grid-cols-1 gap-x-6 gap-y-2 text-sm', !single && 'sm:grid-cols-2')}>
      {items.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-3 border-b border-hairline py-1.5 last:border-0">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right font-medium tabular-nums">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Label-over-value fields in a grid of at least two columns: bold uppercase text-xs labels, no table rules. */
export function FieldGrid({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs font-bold tracking-wide text-muted-foreground uppercase">{k}</dt>
          <dd className="mt-1 font-medium tabular-nums">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

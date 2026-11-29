import type { ReactNode } from 'react';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** Shared card frame for the case page: title, optional right-side tag, body. Each card restyles on its own. */
export function CaseCard({
  title,
  tag,
  children,
  className,
}: {
  title: string;
  tag?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn('gap-4 py-5', className)}>
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
        {tag && <CardAction className="text-xs text-muted-foreground">{tag}</CardAction>}
      </CardHeader>
      <CardContent>{children}</CardContent>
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

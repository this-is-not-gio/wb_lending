'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { KeyboardEvent } from 'react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { initials } from '@/lib/initials';
import { formatCentavos } from '@/lib/money';
import type { DraftSummary } from '@/lib/types';

/**
 * One draft row. The whole row opens the draft, by click or Enter. The button is also a real link so it can be
 * opened in a new tab; its own click is left to the browser so the row handler does not run twice.
 */
export function DraftRow({ draft: d, actionLabel = 'Review and submit' }: { draft: DraftSummary; actionLabel?: string }) {
  const router = useRouter();
  const href = `/cases/new?draft=${d.id}`;
  const open = () => router.push(href);
  const onKeyDown = (e: KeyboardEvent<HTMLTableRowElement>) => {
    if (e.key === 'Enter' && e.target === e.currentTarget) open();
  };
  return (
    <tr
      data-testid="intake-draft-row"
      role="link"
      tabIndex={0}
      aria-label={`Review draft for ${d.applicant.fullName}`}
      onClick={open}
      onKeyDown={onKeyDown}
      className="cursor-pointer outline-none hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <Avatar className="size-8 rounded-md">
            <AvatarFallback className="rounded-md bg-primary text-xs font-extrabold text-primary-foreground">
              {initials(d.applicant.fullName)}
            </AvatarFallback>
          </Avatar>
          <span className="font-semibold text-foreground">{d.applicant.fullName}</span>
        </div>
      </td>
      <td className="whitespace-nowrap px-4 py-3">
        <div>{d.product?.name ?? '—'}</div>
        {d.tenorMonths !== null && <div className="text-xs text-muted-foreground">{d.tenorMonths} mo</div>}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums">
        {d.amount !== null ? formatCentavos(d.amount) : '—'}
      </td>
      <td className="whitespace-nowrap px-4 py-3">{d.source}</td>
      <td className="px-4 py-3">
        {d.flags.length === 0 ? (
          <Badge className="bg-success-bg text-success">Complete</Badge>
        ) : (
          <div className="flex max-w-xs flex-wrap gap-1">
            {d.flags.map((f) => (
              <Badge key={f} className="bg-warning-bg text-warning whitespace-normal">
                {f}
              </Badge>
            ))}
          </div>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right">
        <Button asChild variant="outline" size="sm">
          <Link href={href} onClick={(e) => e.stopPropagation()}>
            {actionLabel}
          </Link>
        </Button>
      </td>
    </tr>
  );
}

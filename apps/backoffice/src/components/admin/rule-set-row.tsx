'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { KeyboardEvent } from 'react';
import { ConfigStatusBadge } from '@/components/admin/config-status-badge';
import { Mono } from '@/components/typography';
import { TableCell, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import type { RuleSetVersionView } from '@/lib/types';

const WHEN: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Manila' };

/** One rule-set row, laid out like a work-queue row. The whole row opens the version, by click or Enter. */
export function RuleSetRow({ rule: r }: { rule: RuleSetVersionView }) {
  const router = useRouter();
  const href = `/admin/policies/${r.version}`;
  const open = () => router.push(href);
  const onKeyDown = (e: KeyboardEvent<HTMLTableRowElement>) => {
    if (e.key === 'Enter' && e.target === e.currentTarget) open();
  };
  return (
    <TableRow
      role="link"
      tabIndex={0}
      aria-label={`Open rule set v${r.version}`}
      data-testid="rule-set-row"
      onClick={open}
      onKeyDown={onKeyDown}
      className="cursor-pointer outline-none focus-visible:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <TableCell>
        <div className="flex items-center gap-3">
          <Avatar className="size-8 rounded-md">
            <AvatarFallback className="rounded-md bg-primary text-xs font-extrabold text-primary-foreground">v{r.version}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <Link href={href} onClick={(e) => e.stopPropagation()} className="font-semibold text-foreground hover:underline">Rule set v{r.version}</Link>
            <div>
              <Mono className="text-xs text-muted-foreground">Ages {r.minAge}–{r.maxAge} · DTI cap {r.dtiCapBasisPoints / 100}%</Mono>
            </div>
          </div>
        </div>
      </TableCell>
      <TableCell><ConfigStatusBadge status={r.status} /></TableCell>
      <TableCell className="whitespace-nowrap">
        <div className="font-semibold text-foreground">{r.author.name}</div>
        <div className="text-xs text-muted-foreground">{r.reviewer ? `Reviewed by ${r.reviewer.name}` : 'Not reviewed'}</div>
      </TableCell>
      <TableCell className="whitespace-nowrap">{r.publishedAt ? new Date(r.publishedAt).toLocaleDateString('en-PH', WHEN) : '—'}</TableCell>
      <TableCell className="text-xs text-muted-foreground">{r.usedBy.length ? r.usedBy.join(', ') : '—'}</TableCell>
    </TableRow>
  );
}

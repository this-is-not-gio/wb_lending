'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { KeyboardEvent } from 'react';
import { ConfigStatusBadge } from '@/components/admin/config-status-badge';
import { Mono } from '@/components/typography';
import { TableCell, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { formatCentavos } from '@/lib/money';
import type { ConfigProductRow } from '@/lib/types';

/**
 * One product row, laid out like a work-queue row: code tile and name, numbers right-aligned and tabular, status
 * badges. The whole row opens the product, by click or Enter; the name is also a real link for a new tab.
 */
export function ProductRow({ product: p }: { product: ConfigProductRow }) {
  const router = useRouter();
  const href = `/admin/products/${encodeURIComponent(p.code)}`;
  const open = () => router.push(href);
  const onKeyDown = (e: KeyboardEvent<HTMLTableRowElement>) => {
    if (e.key === 'Enter' && e.target === e.currentTarget) open();
  };
  const v = p.published;
  const shown = v ?? p.draft;
  return (
    <TableRow
      role="link"
      tabIndex={0}
      aria-label={`Open ${p.name}`}
      data-testid="product-row"
      onClick={open}
      onKeyDown={onKeyDown}
      className="cursor-pointer outline-none focus-visible:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <TableCell>
        <div className="flex items-center gap-3">
          <Avatar className="size-8 rounded-md">
            <AvatarFallback className="rounded-md bg-primary text-xs font-extrabold text-primary-foreground">{p.code.slice(0, 2)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <Link href={href} onClick={(e) => e.stopPropagation()} className="font-semibold text-foreground hover:underline">{p.name}</Link>
            <div>
              <Mono className="text-xs text-muted-foreground">{p.code}{shown ? ` · ${shown.coreProductRef}` : ''}</Mono>
            </div>
          </div>
        </div>
      </TableCell>
      <TableCell className="whitespace-nowrap  text-right font-semibold tabular-nums">
        {v ? `${formatCentavos(v.minAmountCentavos)} – ${formatCentavos(v.maxAmountCentavos)}` : '—'}
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {v ? (
          <>
            <div>{v.minTenorMonths}–{v.maxTenorMonths} mo</div>
            <div className="text-xs text-muted-foreground">Rule set v{v.ruleSetVersion}</div>
          </>
        ) : (
          '—'
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap  text-right font-semibold tabular-nums">{v ? formatCentavos(v.autoApproveLimitCentavos) : '—'}</TableCell>
      <TableCell>
        {v ? <ConfigStatusBadge status="PUBLISHED" version={v.version} /> : <span className="text-xs text-muted-foreground">Not published</span>}
      </TableCell>
      <TableCell>
        {p.draft ? (
          <div>
            <ConfigStatusBadge status={p.draft.status} version={p.draft.version} />
            <div className="mt-1 text-xs text-muted-foreground">by {p.draft.author.name}</div>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </TableCell>
    </TableRow>
  );
}

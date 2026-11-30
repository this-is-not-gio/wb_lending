'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { KeyboardEvent } from 'react';
import { Mono } from '@/components/typography';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { initials } from '@/lib/initials';
import { formatCentavos } from '@/lib/money';
import { reasonText, screeningText } from '@/lib/screening';
import type { AmlEscalationRow } from '@/lib/types';

const whenFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' };

/** One AML escalation row, laid out like a work-queue row. The whole row opens the case; there are no actions. */
export function EscalationRow({ row }: { row: AmlEscalationRow }) {
  const router = useRouter();
  const href = `/cases/${row.applicationId}`;
  const open = () => router.push(href);
  const onKeyDown = (e: KeyboardEvent<HTMLTableRowElement>) => {
    if (e.key === 'Enter' && e.target === e.currentTarget) open();
  };
  return (
    <tr
      role="link"
      tabIndex={0}
      aria-label={`Open ${row.reference}, ${row.applicantName}`}
      onClick={open}
      onKeyDown={onKeyDown}
      className="cursor-pointer outline-none hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <Avatar className="size-8 rounded-md">
            <AvatarFallback className="rounded-md bg-primary text-xs font-extrabold text-primary-foreground">
              {initials(row.applicantName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <Link href={href} onClick={(e) => e.stopPropagation()} className="font-semibold text-foreground hover:underline">
              {row.applicantName}
            </Link>
            <div>
              <Mono className="text-xs text-muted-foreground">{row.reference}</Mono>
            </div>
          </div>
        </div>
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums">{formatCentavos(row.amountCentavos)}</td>
      <td className="whitespace-nowrap px-4 py-3">
        <span className="inline-flex items-center rounded-full border border-warning/30 bg-warning-bg px-2.5 py-0.5 text-xs font-semibold text-warning">
          {screeningText(row.screening)}
        </span>
      </td>
      <td className="min-w-48 max-w-64 px-4 py-3 text-xs text-muted-foreground">{row.reasonCodes.map(reasonText).join(', ')}</td>
      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">{new Date(row.escalatedAt).toLocaleString('en-PH', whenFormat)}</td>
    </tr>
  );
}

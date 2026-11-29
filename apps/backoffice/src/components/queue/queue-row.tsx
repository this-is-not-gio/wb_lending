'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { KeyboardEvent } from 'react';
import { StatusBadge } from '@/components/status-badge';
import { Mono } from '@/components/typography';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ROLE_LABELS } from '@/lib/config';
import { formatCentavos } from '@/lib/money';
import { initials } from '@/lib/initials';
import type { ApplicationSummary } from '@/lib/types';
import { GradeTile } from './grade-tile';
import { SlaCell } from './sla-cell';

/**
 * One work-queue row. The whole row opens the case, by click or Enter. The applicant name is also a real link
 * so it can be opened in a new tab; its own click is left to the browser so the row handler does not run twice.
 */
export function QueueRow({ app }: { app: ApplicationSummary }) {
  const router = useRouter();
  const href = `/cases/${app.id}`;
  const open = () => router.push(href);
  const onKeyDown = (e: KeyboardEvent<HTMLTableRowElement>) => {
    if (e.key === 'Enter' && e.target === e.currentTarget) open();
  };
  return (
    <tr
      role="link"
      tabIndex={0}
      aria-label={`Open ${app.reference}, ${app.applicant.fullName}`}
      onClick={open}
      onKeyDown={onKeyDown}
      className="cursor-pointer outline-none hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <Avatar className="size-8 rounded-md">
            <AvatarFallback className="rounded-md bg-primary text-xs font-extrabold text-primary-foreground">
              {initials(app.applicant.fullName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <Link href={href} onClick={(e) => e.stopPropagation()} className="font-semibold text-foreground hover:underline">
              {app.applicant.fullName}
            </Link>
            <div>
              <Mono className="text-xs text-muted-foreground">{app.reference}</Mono>
            </div>
          </div>
        </div>
      </td>
      <td className="whitespace-nowrap px-4 py-3">
        <div>{app.product.name}</div>
        <div className="text-xs text-muted-foreground">{app.tenorMonths} mo</div>
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums">{formatCentavos(app.amount)}</td>
      <td className="px-4 py-3">
        <StatusBadge status={app.status} />
      </td>
      <td className="min-w-48 max-w-64 px-4 py-3 text-xs text-muted-foreground">{app.reason ?? '—'}</td>
      <td className="px-4 py-3">
        <GradeTile grade={app.grade} />
      </td>
      <td className="whitespace-nowrap px-4 py-3">
        <SlaCell minutesLeft={app.slaMinutesLeft} state={app.slaState} />
      </td>
      <td className="whitespace-nowrap px-4 py-3">
        {app.officer ? (
          <div className="flex items-center gap-3">
            <Avatar className="size-8 rounded-md">
              <AvatarFallback className="rounded-md bg-primary text-xs font-extrabold text-primary-foreground">
                {initials(app.officer.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="font-semibold text-foreground">{app.officer.name}</div>
              <div className="text-xs text-muted-foreground">{ROLE_LABELS[app.officer.role] ?? app.officer.role}</div>
            </div>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </td>
    </tr>
  );
}

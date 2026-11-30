import Link from 'next/link';
import { CaseCard } from '@/components/case/case-card';
import { GradeTile } from '@/components/queue/grade-tile';
import { Mono } from '@/components/typography';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { SlaCell } from '@/components/queue/sla-cell';
import { initials } from '@/lib/initials';
import { formatCentavos } from '@/lib/money';
import type { WorkspaceRow } from '@/lib/types';

/** "Ready to book" / "Waiting for checker": same table design as the cases queue. A row selects the case through `?case=`, so the page stays a server component. */
export function BookingTable({
  title,
  rows,
  emptyText,
  selectedId,
  showMaker = false,
}: {
  title: string;
  rows: WorkspaceRow[];
  emptyText: string;
  selectedId: string | null;
  showMaker?: boolean;
}) {
  return (
    <CaseCard title={title} tag={`${rows.length}`} flush className="gap-0 overflow-hidden pb-0">
      {rows.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <ScrollArea>
          <table aria-label={title} className="min-w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">Applicant</th>
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 text-right font-semibold">Amount</th>
                <th className="px-4 py-3 font-semibold">Grade</th>
                {showMaker && <th className="px-4 py-3 font-semibold">Prepared by</th>}
                <th className="px-4 py-3 font-semibold">SLA</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => {
                const selected = r.applicationId === selectedId;
                return (
                  <tr key={r.applicationId} data-selected={selected} className="bg-transparent hover:bg-muted/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar className="size-8 rounded-md">
                          <AvatarFallback className="rounded-md bg-primary text-xs font-extrabold text-primary-foreground">
                            {initials(r.applicantName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <Link
                            href={`/booking?case=${r.applicationId}`}
                            aria-current={selected ? 'true' : undefined}
                            className="font-semibold text-foreground hover:underline"
                          >
                            {r.applicantName}
                          </Link>
                          <div>
                            <Mono className="text-xs text-muted-foreground">{r.reference}</Mono>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div>{r.productCode}</div>
                      <div className="text-xs text-muted-foreground">{r.tenorMonths} mo</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums">{formatCentavos(r.amount)}</td>
                    <td className="px-4 py-3">
                      <GradeTile grade={r.grade} />
                    </td>
                    {showMaker && <td className="whitespace-nowrap px-4 py-3 font-semibold text-foreground">{r.booking?.preparedBy.name ?? '—'}</td>}
                    <td className="whitespace-nowrap px-4 py-3"><SlaCell minutesLeft={r.slaMinutesLeft} state={r.slaState} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      )}
    </CaseCard>
  );
}

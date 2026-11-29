import Link from 'next/link';
import { CaseCard } from '@/components/case/case-card';
import { Mono } from '@/components/typography';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { waitingTime } from '@/lib/booking-workspace';
import { formatCentavos } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { WorkspaceRow } from '@/lib/types';

/** "Ready to book" / "Waiting for checker": a row selects the case through `?case=`, so the page stays a server component. */
export function BookingTable({
  title,
  rows,
  emptyText,
  selectedId,
  showMaker = false,
  now,
}: {
  title: string;
  rows: WorkspaceRow[];
  emptyText: string;
  selectedId: string | null;
  showMaker?: boolean;
  now: number;
}) {
  return (
    <CaseCard title={title} tag={`${rows.length}`} flush>
      {rows.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <Table aria-label={title}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-6">Applicant</TableHead>
              <TableHead>Product</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              {showMaker && <TableHead>Prepared by</TableHead>}
              <TableHead className="pr-6 text-right">Waiting</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const selected = r.applicationId === selectedId;
              return (
                <TableRow key={r.applicationId} data-selected={selected} className={cn(selected && 'bg-muted')}>
                  <TableCell className="pl-6">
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
                  </TableCell>
                  <TableCell>
                    <div>{r.productCode}</div>
                    <div className="text-xs text-muted-foreground">{r.tenorMonths} mo</div>
                  </TableCell>
                  <TableCell className="text-right font-bold tabular-nums">{formatCentavos(r.amount)}</TableCell>
                  {showMaker && <TableCell>{r.booking?.preparedBy.name ?? '—'}</TableCell>}
                  <TableCell className="pr-6 text-right tabular-nums text-muted-foreground">{waitingTime(r.enteredStageAt, now)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </CaseCard>
  );
}

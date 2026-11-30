import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { restructureBadgeVariant } from '@/components/collections/restructure-panel';
import { CaseCard } from '@/components/case/case-card';
import { StatusTabs } from '@/components/queue/status-tabs';
import { Mono, PageHeader } from '@/components/typography';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { initials } from '@/lib/initials';
import { getRestructures } from '@/lib/api';
import { formatCentavos } from '@/lib/money';
import { RESTRUCTURE_STATUS_LABEL } from '@/lib/restructure';
import type { RestructureStatus } from '@/lib/types';

const STATUSES = Object.keys(RESTRUCTURE_STATUS_LABEL) as RestructureStatus[];
const COLUMNS = ['Borrower', 'Source', 'Status', 'Terms', 'Outstanding', 'Proposed by'];

/** Restructure requests for the collections role (LND-CLX-005), with a status filter. The API enforces the role. */
export default async function RestructuresPage({ searchParams }: { searchParams?: Promise<{ status?: string }> }) {
  const raw = (await searchParams)?.status;
  const status = STATUSES.find((s) => s === raw);
  const all = await getRestructures();
  const rows = status ? all.filter((x) => x.status === status) : all;
  return (
    <div className="space-y-6">
      <PageHeader
        icon={<RefreshCw />}
        title="Restructuring"
        description="Requests to change the repayment terms of a past-due loan. Follow each one from the borrower's request to the approver's decision and the new schedule booked in core banking."
      />
      <StatusTabs
        label="Filter by status"
        active={status ?? 'all'}
        tabs={[
          { key: 'all', label: 'All', count: all.length, href: '/collections/restructures' },
          ...STATUSES.map((s) => ({ key: s, label: RESTRUCTURE_STATUS_LABEL[s], count: all.filter((x) => x.status === s).length, href: `/collections/restructures?status=${s}` })),
        ]}
      />
      {rows.length === 0 ? (
        <CaseCard title="Restructure requests" tag="0">
          <p className="py-6 text-center text-sm font-semibold">No restructure requests</p>
        </CaseCard>
      ) : (
        <CaseCard title="Restructure requests" tag={`${rows.length}`} flush className="gap-0 overflow-hidden pb-0">
          <ScrollArea>
            <table className="min-w-full text-sm">
              <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>{COLUMNS.map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr key={r.id} data-testid="restructure-list-row" className="hover:bg-muted/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar className="size-8 rounded-md">
                          <AvatarFallback className="rounded-md bg-primary text-xs font-extrabold text-primary-foreground">{initials(r.borrowerName)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <Link href={`/collections/${r.loanAccountId}`} className="font-semibold text-foreground hover:underline">{r.borrowerName}</Link>
                          <div><Mono className="text-xs text-muted-foreground">{r.accountNumber}</Mono></div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">{r.source === 'BORROWER' ? 'Borrower' : 'Collector'}</td>
                    <td className="px-4 py-3"><Badge variant={restructureBadgeVariant(r.status)}>{RESTRUCTURE_STATUS_LABEL[r.status]}</Badge></td>
                    <td className="whitespace-nowrap px-4 py-3">{r.tenorMonths ? `${r.tenorMonths} months${r.holiday ? ' + holiday' : ''}` : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-bold tabular-nums">{r.outstandingPrincipalCentavos !== null ? formatCentavos(r.outstandingPrincipalCentavos) : '—'}</td>
                    <td className="px-4 py-3">{r.proposedByName ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        </CaseCard>
      )}
    </div>
  );
}

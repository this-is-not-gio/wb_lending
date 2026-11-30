import Link from 'next/link';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { restructureBadgeVariant } from '@/components/collections/restructure-panel';
import { PageHeader } from '@/components/typography';
import { getRestructures } from '@/lib/api';
import { formatCentavos } from '@/lib/money';
import { RESTRUCTURE_STATUS_LABEL } from '@/lib/restructure';
import type { RestructureStatus } from '@/lib/types';

const STATUSES = Object.keys(RESTRUCTURE_STATUS_LABEL) as RestructureStatus[];
const COLUMNS = ['Borrower', 'Account', 'Source', 'Status', 'Terms', 'Outstanding', 'Proposed by'];

/** Restructure requests for the collections role (LND-CLX-005), with a status filter. The API enforces the role. */
export default async function RestructuresPage({ searchParams }: { searchParams?: Promise<{ status?: string }> }) {
  const raw = (await searchParams)?.status;
  const status = STATUSES.find((s) => s === raw);
  const rows = await getRestructures(status);
  return (
    <div className="space-y-6">
      <Link href="/collections" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Collections
      </Link>
      <PageHeader
        icon={<RefreshCw />}
        title="Restructuring"
        description={`${rows.length} ${rows.length === 1 ? 'request' : 'requests'}${status ? ` · ${RESTRUCTURE_STATUS_LABEL[status]}` : ''}.`}
      />
      <nav className="flex flex-wrap gap-2 text-sm" aria-label="Filter by status">
        <Link href="/collections/restructures" className={`rounded-full border px-3 py-1 ${status ? '' : 'bg-primary text-primary-foreground'}`}>All</Link>
        {STATUSES.map((s) => (
          <Link key={s} href={`/collections/restructures?status=${s}`} className={`rounded-full border px-3 py-1 ${status === s ? 'bg-primary text-primary-foreground' : ''}`}>
            {RESTRUCTURE_STATUS_LABEL[s]}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <div className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
          <p className="font-semibold">No restructure requests</p>
        </div>
      ) : (
        <ScrollArea className="rounded-lg border bg-card shadow-sm">
          <table className="min-w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>{COLUMNS.map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.id} data-testid="restructure-list-row">
                  <td className="px-4 py-3 font-semibold"><Link href={`/collections/${r.loanAccountId}`} className="hover:underline">{r.borrowerName}</Link></td>
                  <td className="px-4 py-3 font-mono text-xs">{r.accountNumber}</td>
                  <td className="px-4 py-3">{r.source === 'BORROWER' ? 'Borrower' : 'Collector'}</td>
                  <td className="px-4 py-3"><Badge variant={restructureBadgeVariant(r.status)}>{RESTRUCTURE_STATUS_LABEL[r.status]}</Badge></td>
                  <td className="px-4 py-3">{r.tenorMonths ? `${r.tenorMonths} months${r.holiday ? ' + holiday' : ''}` : '—'}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">{r.outstandingPrincipalCentavos !== null ? formatCentavos(r.outstandingPrincipalCentavos) : '—'}</td>
                  <td className="px-4 py-3">{r.proposedByName ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      )}
    </div>
  );
}

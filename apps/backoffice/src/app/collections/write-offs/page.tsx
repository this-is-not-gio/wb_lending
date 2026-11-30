import Link from 'next/link';
import { FileX2 } from 'lucide-react';
import { StatusTabs } from '@/components/queue/status-tabs';
import { Mono, PageHeader } from '@/components/typography';
import { CaseCard } from '@/components/case/case-card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { initials } from '@/lib/initials';
import { RecordRecoveryForm } from '@/components/write-off/record-recovery-form';
import { getWriteOffs } from '@/lib/api';
import { formatCentavos } from '@/lib/money';
import { WRITE_OFF_STATUS_LABEL, writeOffBadgeVariant } from '@/lib/write-off';
import type { WriteOffStatus } from '@/lib/types';

const STATUSES = Object.keys(WRITE_OFF_STATUS_LABEL) as WriteOffStatus[];

/** Write-off requests for the collections role (LND-CLX-008), with a status filter and Record recovery on written-off rows. */
export default async function CollectionsWriteOffsPage({ searchParams }: { searchParams?: Promise<{ status?: string }> }) {
  const raw = (await searchParams)?.status;
  const status = STATUSES.find((s) => s === raw);
  const all = await getWriteOffs();
  const rows = status ? all.filter((x) => x.status === status) : all;
  return (
    <div className="space-y-6">
      <PageHeader
        icon={<FileX2 />}
        title="Write-offs"
        description="Loans recommended for write-off and the money recovered afterwards. An approver decides each recommendation; once a loan is written off, record every recovery against it."
      />
      <StatusTabs
        label="Filter by status"
        active={status ?? 'all'}
        tabs={[
          { key: 'all', label: 'All', count: all.length, href: '/collections/write-offs' },
          ...STATUSES.map((s) => ({ key: s, label: WRITE_OFF_STATUS_LABEL[s], count: all.filter((x) => x.status === s).length, href: `/collections/write-offs?status=${s}` })),
        ]}
      />
      {rows.length === 0 ? (
        <CaseCard title="Write-off requests" tag="0">
          <p className="py-6 text-center text-sm font-semibold">No write-off requests</p>
        </CaseCard>
      ) : (
        <CaseCard title="Write-off requests" tag={`${rows.length}`} flush className="gap-0 overflow-hidden pb-0">
          <ScrollArea>
            <table className="min-w-full text-sm">
              <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  {['Borrower', 'Status', 'Amount', 'Recommended by', 'Reason', 'Recovered', 'Remaining'].map((h) => (
                    <th key={h} className={`px-4 py-3 font-semibold ${h === 'Amount' || h === 'Recovered' || h === 'Remaining' ? 'text-right' : ''}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              {rows.map((w) => (
                <tbody key={w.id} className="divide-y border-b last:border-b-0">
                  <tr data-testid="write-off-list-row" className="hover:bg-muted/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar className="size-8 rounded-md">
                          <AvatarFallback className="rounded-md bg-primary text-xs font-extrabold text-primary-foreground">{initials(w.borrowerName)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <Link href={`/collections/${w.loanAccountId}`} className="font-semibold text-foreground hover:underline">{w.borrowerName}</Link>
                          <div><Mono className="text-xs text-muted-foreground">{w.accountNumber}</Mono></div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><Badge variant={writeOffBadgeVariant(w.status)}>{WRITE_OFF_STATUS_LABEL[w.status]}</Badge></td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums">{formatCentavos(w.amountCentavos)}</td>
                    <td className="px-4 py-3">{w.recommendedByName ?? '—'}</td>
                    <td className="min-w-48 max-w-64 px-4 py-3 text-xs text-muted-foreground">{w.reason}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{w.status === 'WRITTEN_OFF' ? formatCentavos(w.recoveredCentavos) : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{w.status === 'WRITTEN_OFF' ? formatCentavos(w.remainingCentavos) : '—'}</td>
                  </tr>
                  {(w.recoveries.length > 0 || (w.status === 'WRITTEN_OFF' && w.remainingCentavos > 0)) && (
                    <tr>
                      <td colSpan={7} className="space-y-3 bg-muted/30 px-4 py-3">
                        {w.recoveries.length > 0 && (
                          <ul className="space-y-1 text-sm">
                            {w.recoveries.map((r) => (
                              <li key={r.id}>
                                {r.receivedOn} · <span className="font-mono tabular-nums">{formatCentavos(r.amountCentavos)}</span>
                                {r.note ? ` · ${r.note}` : ''} · {r.recordedByName ?? '—'}
                              </li>
                            ))}
                          </ul>
                        )}
                        {w.status === 'WRITTEN_OFF' && w.remainingCentavos > 0 && <RecordRecoveryForm writeOffId={w.id} />}
                      </td>
                    </tr>
                  )}
                </tbody>
              ))}
            </table>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        </CaseCard>
      )}
    </div>
  );
}

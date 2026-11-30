import Link from 'next/link';
import { ArrowLeft, FileX2 } from 'lucide-react';
import { PageHeader } from '@/components/typography';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RecordRecoveryForm } from '@/components/write-off/record-recovery-form';
import { WriteOffPanel } from '@/components/write-off/write-off-panel';
import { getWriteOffs } from '@/lib/api';
import { formatCentavos } from '@/lib/money';
import { WRITE_OFF_STATUS_LABEL } from '@/lib/write-off';
import type { WriteOffStatus } from '@/lib/types';

const STATUSES = Object.keys(WRITE_OFF_STATUS_LABEL) as WriteOffStatus[];

/** Write-off requests for the collections role (LND-CLX-008), with a status filter and Record recovery on written-off rows. */
export default async function CollectionsWriteOffsPage({ searchParams }: { searchParams?: Promise<{ status?: string }> }) {
  const raw = (await searchParams)?.status;
  const status = STATUSES.find((s) => s === raw);
  const rows = await getWriteOffs(status);
  return (
    <div className="space-y-6">
      <Link href="/collections" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Collections
      </Link>
      <PageHeader
        icon={<FileX2 />}
        title="Write-offs"
        description={`${rows.length} ${rows.length === 1 ? 'request' : 'requests'}${status ? ` · ${WRITE_OFF_STATUS_LABEL[status]}` : ''}.`}
      />
      <nav className="flex flex-wrap gap-2 text-sm" aria-label="Filter by status">
        <Link href="/collections/write-offs" className={`rounded-full border px-3 py-1 ${status ? '' : 'bg-primary text-primary-foreground'}`}>All</Link>
        {STATUSES.map((s) => (
          <Link key={s} href={`/collections/write-offs?status=${s}`} className={`rounded-full border px-3 py-1 ${status === s ? 'bg-primary text-primary-foreground' : ''}`}>
            {WRITE_OFF_STATUS_LABEL[s]}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <div className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
          <p className="font-semibold">No write-off requests</p>
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((w) => (
            <Card key={w.id} data-testid="write-off-list-row">
              <CardHeader>
                <CardTitle className="flex flex-wrap items-baseline gap-x-3">
                  <Link href={`/collections/${w.loanAccountId}`} className="hover:underline">{w.borrowerName}</Link>
                  <span className="font-mono text-xs font-normal text-muted-foreground">{w.accountNumber}</span>
                  <span className="text-sm font-normal text-muted-foreground">Amount {formatCentavos(w.amountCentavos)}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <WriteOffPanel writeOff={w} />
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
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

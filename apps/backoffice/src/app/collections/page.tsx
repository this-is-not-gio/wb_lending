import Link from 'next/link';
import { AlarmClock } from 'lucide-react';
import { getCollectionsQueue, getCollectionsSummary } from '@/lib/api';
import { formatCentavos } from '@/lib/money';
import type { Bucket } from '@/lib/types';
import { withModuleOff } from '@/lib/module';
import { PageHeader } from '@/components/typography';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { PROMISE_STATUS_LABEL } from '@/lib/collections';

const COLUMNS = ['Borrower', 'Account', 'DPD', 'Bucket', 'Overdue', 'Next action', 'Promise', 'Last activity'];
const RIGHT = new Set(['DPD', 'Overdue']);
const BUCKET_LABEL: Record<Bucket, string> = { '1-30': '1–30 days', '31-60': '31–60 days', '61-90': '61–90 days', '90+': '90+ days' };
const BUCKET_TONE: Record<Bucket, string> = {
  '1-30': 'text-foreground', '31-60': 'text-warning', '61-90': 'text-danger', '90+': 'text-danger',
};

const MANILA = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Delinquency overview and collector queue (LND-CLX-001/004). The API enforces the collections role. */
export default withModuleOff(async function CollectionsPage() {
  const [summary, rows] = await Promise.all([getCollectionsSummary(), getCollectionsQueue()]);

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<AlarmClock />}
        title="Collections"
        description={`Delinquent loans as of ${summary.businessDate} (Manila). ${summary.totalCount} loans, ${formatCentavos(summary.totalOverdueCentavos)} overdue.`}
        actions={<div className="flex gap-2"><Button asChild variant="outline"><Link href="/collections/restructures">Restructuring</Link></Button><Button asChild variant="outline"><Link href="/collections/write-offs">Write-offs</Link></Button></div>}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summary.buckets.map((b) => (
          <Card key={b.bucket} className="py-4" data-slot="bucket-card">
            <CardContent className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{BUCKET_LABEL[b.bucket]}</p>
              <p className={`font-mono text-3xl font-extrabold tabular-nums ${BUCKET_TONE[b.bucket]}`}>{b.count}</p>
              <p className="text-xs text-muted-foreground">{formatCentavos(b.overdueCentavos)} overdue</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
          <p className="font-semibold">No delinquent loans</p>
          <p className="mt-1 text-sm text-muted-foreground">Every booked loan is current.</p>
        </div>
      ) : (
        <ScrollArea className="rounded-lg border bg-card shadow-sm">
          <table className="min-w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                {COLUMNS.map((h) => (
                  <th key={h} className={`px-4 py-3 font-semibold ${RIGHT.has(h) ? 'text-right' : ''}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.loanAccountId} data-testid="collections-row">
                  <td className="px-4 py-3 font-semibold">
                    <Link href={`/collections/${r.loanAccountId}`} className="hover:underline">{r.borrowerName}</Link>
                    {r.escalated && <Badge variant="destructive" className="ml-2">Escalated</Badge>}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{r.accountNumber}</td>
                  <td className={`px-4 py-3 text-right font-mono tabular-nums ${BUCKET_TONE[r.bucket]}`}>{r.dpd}</td>
                  <td className="px-4 py-3">{r.bucket}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatCentavos(r.overdueCentavos)}</td>
                  <td className="px-4 py-3">{r.nextAction}</td>
                  <td className="px-4 py-3" data-testid="promise-cell">
                    {r.promise ? `${PROMISE_STATUS_LABEL[r.promise.status]} · ${formatCentavos(r.promise.amountCentavos)} by ${r.promise.payBy}` : 'None'}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {r.latestActivity
                      ? `${r.latestActivity.summary}${r.latestActivity.automated ? ' · Automated' : ''} · ${MANILA.format(new Date(r.latestActivity.occurredAt))}`
                      : 'None'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      )}
    </div>
  );
});

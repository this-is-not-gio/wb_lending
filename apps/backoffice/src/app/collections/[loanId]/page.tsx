import Link from 'next/link';
import { ArrowLeft, PhoneCall } from 'lucide-react';
import { getCollectionAccount } from '@/lib/api';
import { blockedMessage } from '@/lib/collections';
import { formatCentavos } from '@/lib/money';
import { PageHeader } from '@/components/typography';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { LogContactForm } from '@/components/collections/log-contact-form';
import { PromisePanel } from '@/components/collections/promise-panel';
import { ProposeRestructureForm } from '@/components/collections/propose-restructure-form';
import { RecordPromiseForm } from '@/components/collections/record-promise-form';
import { RestructurePanel } from '@/components/collections/restructure-panel';
import { RecommendWriteOffForm } from '@/components/write-off/recommend-write-off-form';
import { WriteOffPanel } from '@/components/write-off/write-off-panel';
import { canRecommendWriteOff } from '@/lib/write-off';

const MANILA = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const hhmm = (t: string) => {
  const h = Number(t.slice(0, 2));
  return `${h % 12 === 0 ? 12 : h % 12}:${t.slice(3, 5)} ${h < 12 ? 'AM' : 'PM'}`;
};

/** One delinquent loan: summary, schedule, contact history and the Log contact form (LND-CLX-004/007). The API enforces the rules. */
export default async function CollectionAccountPage({ params }: { params: Promise<{ loanId: string }> }) {
  const { loanId } = await params;
  const v = await getCollectionAccount(loanId);
  const rules = v.contactRules;
  const reason = blockedMessage(rules);
  // Cosmetic: the API refuses a request on a current loan or while another is active.
  const restructureStatus = v.restructure?.status;
  const canPropose = v.dpd > 0 && (!restructureStatus || ['REQUESTED', 'REJECTED', 'BOOKED'].includes(restructureStatus));

  return (
    <div className="space-y-6">
      <Link href="/collections" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Collections
      </Link>
      <PageHeader
        icon={<PhoneCall />}
        title={v.borrowerName}
        description={<><span className="font-mono">{v.accountNumber}</span> · {v.dpd} DPD{v.bucket ? ` · ${v.bucket}` : ''}</>}
      />

      <Card className="py-4" data-slot="account-summary">
        <CardContent>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3 xl:grid-cols-5">
            {([
              ['DPD', String(v.dpd)],
              ['Bucket', v.bucket ?? '—'],
              ['Overdue', formatCentavos(v.overdueCentavos)],
              ['Outstanding principal', formatCentavos(v.outstandingPrincipalCentavos)],
              ['Next action', v.nextAction ?? '—'],
            ] as const).map(([k, val]) => (
              <div key={k}>
                <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{k}</dt>
                <dd className="mt-0.5 font-semibold">{val}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader><CardTitle>Schedule</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea>
                <table className="min-w-full text-sm" data-testid="schedule">
                  <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-4 font-semibold">#</th>
                      <th className="py-2 pr-4 font-semibold">Due</th>
                      <th className="py-2 pr-4 text-right font-semibold">Amount</th>
                      <th className="py-2 text-right font-semibold">Paid</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {v.installments.map((i) => (
                      <tr key={i.number}>
                        <td className="py-2 pr-4 font-mono tabular-nums">{i.number}</td>
                        <td className="py-2 pr-4">{i.dueDate}</td>
                        <td className="py-2 pr-4 text-right font-mono tabular-nums">{formatCentavos(i.totalCentavos)}</td>
                        <td className="py-2 text-right font-mono tabular-nums">{formatCentavos(i.paidCentavos)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <ScrollBar orientation="horizontal" />
              </ScrollArea>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Contact history</CardTitle></CardHeader>
            <CardContent>
              {v.history.length === 0 ? (
                <p className="text-sm text-muted-foreground">No contacts yet.</p>
              ) : (
                <ul className="divide-y" data-testid="history">
                  {v.history.map((h) => (
                    <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                      <span className="font-semibold">{h.summary}</span>
                      {h.automated && <Badge variant="secondary">Automated</Badge>}
                      <span className="text-muted-foreground">
                        {MANILA.format(new Date(h.occurredAt))}{h.actorName ? ` · ${h.actorName}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card data-slot="contact-rules">
            <CardHeader><CardTitle>Contact rules</CardTitle></CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p>Window: {hhmm(rules.window.start)}–{hhmm(rules.window.end)} Manila</p>
              <p>Today: {rules.contactsToday} of {rules.dailyLimit} contacts</p>
              {reason ? <p className="font-semibold text-danger" role="status">{reason}</p> : <p className="text-muted-foreground">A contact is allowed now.</p>}
            </CardContent>
          </Card>
          <Card data-slot="promise-panel">
            <CardHeader><CardTitle>Promise to pay</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <PromisePanel promises={v.promises} />
              {v.promises[0]?.status !== 'OPEN' && <RecordPromiseForm loanId={v.loanAccountId} />}
            </CardContent>
          </Card>
          <Card data-slot="restructure-panel">
            <CardHeader><CardTitle>Restructuring</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <RestructurePanel restructure={v.restructure} />
              {canPropose && (
                <ProposeRestructureForm
                  loanId={v.loanAccountId}
                  outstandingCentavos={v.outstandingPrincipalCentavos}
                  requestId={v.restructure?.status === 'REQUESTED' ? v.restructure.id : undefined}
                />
              )}
            </CardContent>
          </Card>
          <Card data-slot="write-off-panel">
            <CardHeader><CardTitle>Write-off</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <WriteOffPanel writeOff={v.writeOff} />
              {/* Cosmetic: the API enforces 120+ DPD, one live request and the role. */}
              {canRecommendWriteOff(v.dpd, v.writeOff?.status) && <RecommendWriteOffForm loanId={v.loanAccountId} />}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Log contact</CardTitle></CardHeader>
            <CardContent><LogContactForm loanId={v.loanAccountId} rules={rules} /></CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

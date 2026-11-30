import Link from 'next/link';
import { Send } from 'lucide-react';
import { getBookingWorkspace } from '@/lib/api';
import { WorkspaceForbidden } from '@/components/booking/workspace-forbidden';
import { CaseCard } from '@/components/case/case-card';
import { KpiCard } from '@/components/queue/kpi-card';
import { Mono, PageHeader } from '@/components/typography';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { initials } from '@/lib/initials';
import { formatCentavos } from '@/lib/money';

const whenFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' };

export default async function DisbursementsPage() {
  const ws = await getBookingWorkspace();
  if (!ws) return <WorkspaceForbidden />;

  return (
    <div className="space-y-6">
      <PageHeader icon={<Send />} title="Disbursements" description="Loans booked in core banking and released to the borrower." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Disbursed today" value={ws.counts.disbursedToday} hint="Loans released today (Manila time)" />
        <KpiCard label="Disbursed loans" value={ws.disbursed.length} hint="Most recent releases" />
      </div>

      <CaseCard title="Disbursed loans" tag={`${ws.disbursed.length}`} flush className="gap-0 overflow-hidden pb-0">
        {ws.disbursed.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-muted-foreground">No disbursements yet.</p>
        ) : (
          <ScrollArea>
            <table aria-label="Disbursed loans" className="min-w-full text-sm">
              <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Borrower</th>
                  <th className="px-4 py-3 font-semibold">Loan account</th>
                  <th className="px-4 py-3 text-right font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Disbursement reference</th>
                  <th className="px-4 py-3 font-semibold">Released</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {ws.disbursed.map((d) => (
                  <tr key={d.applicationId} className="bg-transparent hover:bg-muted/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar className="size-8 rounded-md">
                          <AvatarFallback className="rounded-md bg-primary text-xs font-extrabold text-primary-foreground">
                            {initials(d.applicantName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <Link href={`/cases/${d.applicationId}`} className="font-semibold text-foreground hover:underline">
                            {d.applicantName}
                          </Link>
                          <div>
                            <Mono className="text-xs text-muted-foreground">{d.reference}</Mono>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3"><Mono>{d.accountNumber}</Mono></td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums">{formatCentavos(d.amount)}</td>
                    <td className="whitespace-nowrap px-4 py-3"><Mono>{d.disbursementReference}</Mono></td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{new Date(d.disbursedAt).toLocaleString('en-PH', whenFormat)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        )}
      </CaseCard>
    </div>
  );
}

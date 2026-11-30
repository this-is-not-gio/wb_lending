import Link from 'next/link';
import { Send } from 'lucide-react';
import { getBookingWorkspace } from '@/lib/api';
import { WorkspaceForbidden } from '@/components/booking/workspace-forbidden';
import { CaseCard } from '@/components/case/case-card';
import { Mono, PageHeader } from '@/components/typography';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatCentavos } from '@/lib/money';

const whenFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' };

export default async function DisbursementsPage() {
  const ws = await getBookingWorkspace();
  if (!ws) return <WorkspaceForbidden />;

  return (
    <div className="space-y-6">
      <PageHeader icon={<Send />} title="Disbursements" description="Loans booked in core banking and released to the borrower." />
      <CaseCard title="Disbursed loans" tag={`${ws.disbursed.length}`} flush>
        {ws.disbursed.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-muted-foreground">No disbursements yet.</p>
        ) : (
          <Table aria-label="Disbursed loans">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-6">Borrower</TableHead>
                <TableHead>Loan account</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Disbursement reference</TableHead>
                <TableHead className="pr-6">Released</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ws.disbursed.map((d) => (
                <TableRow key={d.applicationId}>
                  <TableCell className="pl-6">
                    <Link href={`/cases/${d.applicationId}`} className="font-semibold text-foreground hover:underline">
                      {d.applicantName}
                    </Link>
                    <div>
                      <Mono className="text-xs text-muted-foreground">{d.reference}</Mono>
                    </div>
                  </TableCell>
                  <TableCell><Mono>{d.accountNumber}</Mono></TableCell>
                  <TableCell className="text-right font-bold tabular-nums">{formatCentavos(d.amount)}</TableCell>
                  <TableCell><Mono>{d.disbursementReference}</Mono></TableCell>
                  <TableCell className="pr-6 whitespace-nowrap text-muted-foreground">
                    {new Date(d.disbursedAt).toLocaleString('en-PH', whenFormat)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CaseCard>
    </div>
  );
}

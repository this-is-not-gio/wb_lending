import { CaseCard, KeyValues } from '@/components/case/case-card';
import { Mono } from '@/components/typography';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { scheduleRows } from '@/lib/booking';
import { formatCentavos } from '@/lib/money';
import type { BookingRequest, DisbursementView, InstallmentView, LoanAccount } from '@/lib/types';

interface Props {
  bookingRequest: BookingRequest | null;
  loanAccount: LoanAccount | null;
  schedule: InstallmentView[];
  disbursement: DisbursementView | null;
}

/** Read-only part of the old Booking panel: frozen request terms, loan account, schedule and disbursement. */
export function LoanAccountCard({ bookingRequest, loanAccount, schedule, disbursement }: Props) {
  const request = bookingRequest && bookingRequest.status !== 'REJECTED' ? bookingRequest : null;
  if (!request && !loanAccount) return null;
  const rows = scheduleRows(schedule);
  return (
    <CaseCard title="Loan account" tag={loanAccount ? <Mono>{loanAccount.accountNumber}</Mono> : undefined}>
      <div className="space-y-5">
        {request && (
          <KeyValues items={[
            ['Booking amount', formatCentavos(request.amount)],
            ['Tenor', `${request.tenorMonths} months`],
            ['Grade', request.grade],
            ['Monthly rate', `${(request.monthlyRateBps / 100).toFixed(2)}%`],
            ['Total interest', formatCentavos(request.totalInterestCentavos)],
            ['Processing fee', formatCentavos(request.processingFeeCentavos)],
            ['Total repayable', formatCentavos(request.totalRepayableCentavos)],
            ['First due date', request.firstDueDate],
            ['Request status', request.status],
          ]} />
        )}
        {loanAccount && (
          <div className="space-y-3 border-t border-hairline pt-4">
            <KeyValues items={[
              ['Account number', <Mono key="acct">{loanAccount.accountNumber}</Mono>],
              ['Principal', formatCentavos(loanAccount.principalCentavos)],
              ['Total repayable', formatCentavos(loanAccount.totalRepayableCentavos)],
              ['First due date', loanAccount.firstDueDate],
              ['Disbursement reference', disbursement ? <Mono key="disb">{disbursement.reference}</Mono> : 'Not yet disbursed'],
              ['Net disbursed', disbursement ? formatCentavos(disbursement.amountCentavos) : '—'],
            ]} />
            <div className="max-h-96 overflow-auto rounded-md border">
              <Table aria-label="Repayment schedule">
                <TableHeader className="sticky top-0 bg-muted">
                  <TableRow className="hover:bg-transparent">
                    <TableHead>#</TableHead><TableHead>Due</TableHead>
                    <TableHead className="text-right">Principal</TableHead><TableHead className="text-right">Interest</TableHead><TableHead className="text-right">Installment</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="tabular-nums">
                  {rows.map((r) => (
                    <TableRow key={r.number}>
                      <TableCell>{r.number}</TableCell><TableCell>{r.dueDate}</TableCell>
                      <TableCell className="text-right">{r.principal}</TableCell><TableCell className="text-right">{r.interest}</TableCell>
                      <TableCell className="text-right font-medium">{r.total}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </div>
    </CaseCard>
  );
}

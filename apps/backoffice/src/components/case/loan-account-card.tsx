import type * as React from 'react';
import { CaseCard, FieldGrid } from '@/components/case/case-card';
import { Mono } from '@/components/typography';
import { scheduleRows } from '@/lib/booking';
import { formatCentavos } from '@/lib/money';
import type { BookingRequest, DisbursementView, InstallmentView, LoanAccount } from '@/lib/types';

interface Props {
  bookingRequest: BookingRequest | null;
  loanAccount: LoanAccount | null;
  schedule: InstallmentView[];
  disbursement: DisbursementView | null;
}

/** A titled block inside the card, so the booking terms and the loan account read as two separate sections. */
function Section({ title, hint, flush = false, children }: { title: string; hint?: React.ReactNode; flush?: boolean; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-lg border bg-card">
      <header className="flex items-center justify-between gap-3 border-b bg-muted px-4 py-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</h3>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </header>
      <div className={flush ? undefined : 'space-y-4 p-4'}>{children}</div>
    </section>
  );
}

/** A headline figure with its label, set apart from the detail grid. */
function Figure({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-extrabold tabular-nums tracking-tight">{children}</p>
    </div>
  );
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
          <Section title="Booking terms" hint={request.status}>
            <div className="grid grid-cols-2 gap-4 border-b pb-4">
              <Figure label="Booking amount">{formatCentavos(request.amount)}</Figure>
              <Figure label="Total repayable">{formatCentavos(request.totalRepayableCentavos)}</Figure>
            </div>
            <FieldGrid items={[
              ['Tenor', `${request.tenorMonths} months`],
              ['Grade', request.grade],
              ['Monthly rate', `${(request.monthlyRateBps / 100).toFixed(2)}%`],
              ['Total interest', formatCentavos(request.totalInterestCentavos)],
              ['Processing fee', formatCentavos(request.processingFeeCentavos)],
              ['First due date', request.firstDueDate],
            ]} />
          </Section>
        )}
        {loanAccount && (
          <Section title="Loan account" hint={disbursement ? 'Disbursed' : 'Not yet disbursed'} flush>
            <div className="grid grid-cols-2 gap-4 p-4">
              <Figure label="Account number"><Mono>{loanAccount.accountNumber}</Mono></Figure>
              <Figure label="Net disbursed">{disbursement ? formatCentavos(disbursement.amountCentavos) : '—'}</Figure>
            </div>
            <div className="max-h-96 overflow-auto border-t">
              <table aria-label="Repayment schedule" className="min-w-full text-sm">
                <thead className="sticky top-0 bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">#</th>
                    <th className="px-4 py-2.5 font-semibold">Due</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Principal</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Interest</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Installment</th>
                  </tr>
                </thead>
                <tbody className="divide-y tabular-nums">
                  {rows.map((r) => (
                    <tr key={r.number} className="hover:bg-muted/60">
                      <td className="px-4 py-2.5">{r.number}</td>
                      <td className="whitespace-nowrap px-4 py-2.5">{r.dueDate}</td>
                      <td className="px-4 py-2.5 text-right">{r.principal}</td>
                      <td className="px-4 py-2.5 text-right">{r.interest}</td>
                      <td className="px-4 py-2.5 text-right font-bold">{r.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        )}
      </div>
    </CaseCard>
  );
}

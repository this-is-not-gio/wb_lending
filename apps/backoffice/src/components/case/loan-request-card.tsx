import { CaseCard } from '@/components/case/case-card';
import { formatCentavos } from '@/lib/money';
import { previewMonthlyPayment } from '@/lib/review';

/** The ask: amount, tenor and an estimated monthly payment (UX estimate from the grade; the API prices the loan). */
export function LoanRequestCard({ amount, tenorMonths, grade }: { amount: number; tenorMonths: number; grade: string | null }) {
  const monthly = previewMonthlyPayment(amount, tenorMonths, grade);
  const items: [string, string, string | null][] = [
    ['Loan amount', formatCentavos(amount), null],
    ['Tenor', `${tenorMonths} months`, null],
    ['Est. per month', monthly === null ? '—' : formatCentavos(monthly), monthly === null ? 'No grade, so no estimate' : null],
  ];
  return (
    <CaseCard title="Loan request" tag="Estimate">
      <dl className="flex flex-wrap justify-between gap-x-8 gap-y-3">
        {items.map(([label, value, hint]) => (
          <div key={label} className="flex flex-col gap-0.5">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-lg font-bold tabular-nums">{value}</dd>
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          </div>
        ))}
      </dl>
    </CaseCard>
  );
}

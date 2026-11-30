import { CaseCard } from '@/components/case/case-card';
import { formatCentavos } from '@/lib/money';
import { previewMonthlyPayment } from '@/lib/review';

/**
 * The ask: amount, tenor and an estimated monthly payment (UX estimate from the grade; the API prices the loan).
 * When a counter-offer or the approved terms replace the ask, the replaced values are struck through and the new ones shown beside them.
 */
export function LoanRequestCard({ amount, tenorMonths, grade, replacement = null }: {
  amount: number;
  tenorMonths: number;
  grade: string | null;
  replacement?: { amount: number; tenorMonths: number } | null;
}) {
  const monthly = previewMonthlyPayment(amount, tenorMonths, grade);
  const newMonthly = replacement ? previewMonthlyPayment(replacement.amount, replacement.tenorMonths, grade) : null;
  const money = (v: number | null) => (v === null ? '—' : formatCentavos(v));
  // [label, requested value, replacing value or null when unchanged, hint]
  const items: [string, string, string | null, string | null][] = [
    ['Loan amount', formatCentavos(amount), replacement && replacement.amount !== amount ? formatCentavos(replacement.amount) : null, null],
    ['Tenor', `${tenorMonths} months`, replacement && replacement.tenorMonths !== tenorMonths ? `${replacement.tenorMonths} months` : null, null],
    [
      'Est. per month',
      money(monthly),
      replacement && newMonthly !== monthly ? money(newMonthly) : null,
      monthly === null ? 'No grade, so no estimate' : null,
    ],
  ];
  return (
    <CaseCard title="Loan request" tag="Estimate">
      <dl className="flex flex-wrap justify-between gap-x-8 gap-y-3">
        {items.map(([label, value, newValue, hint]) => (
          <div key={label} className="flex flex-col gap-0.5">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-lg font-bold tabular-nums">
              {newValue ? (
                <>
                  <s data-testid="replaced-value" className="font-normal text-muted-foreground">{value}</s>{' '}
                  <span data-testid="replacing-value">{newValue}</span>
                </>
              ) : (
                value
              )}
            </dd>
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          </div>
        ))}
      </dl>
    </CaseCard>
  );
}

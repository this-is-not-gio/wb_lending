import { CheckCircle2 } from 'lucide-react';
import { formatCentavos } from '@/lib/money';
import type { ApprovedTerms, ReviewAction, Role } from '@/lib/types';

const FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' };

const NEXT_STEP: Record<string, string> = {
  LOAN_OPS: 'Prepare the booking to send it for a second check.',
  LOAN_OPS_SUPERVISOR: 'Waiting for Loan Operations to prepare the booking.',
};

/**
 * Shown in the Next action card once the application is APPROVED, to every role. Read only.
 * The booking and check steps that follow are connected separately.
 */
export function ApprovedCallout({ approval, terms, role }: { approval: ReviewAction | null; terms: ApprovedTerms | null; role: Role }) {
  const approver = approval?.kind === 'APPROVAL' && approval.action === 'APPROVE' ? approval : null;
  const rows: [string, string][] = terms
    ? [
        ['Amount', formatCentavos(terms.amount)],
        ['Term', `${terms.tenorMonths} months`],
        ['Monthly payment', formatCentavos(terms.monthlyPaymentCentavos)],
        ['Risk grade', terms.grade],
      ]
    : [];
  return (
    <div role="status" className="overflow-hidden rounded-lg border border-neutral-200 bg-white text-sm text-neutral-900" data-testid="approved-callout">
      <div className="flex items-start gap-3 border-b border-neutral-200 bg-neutral-100 px-4 py-3">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
        <div>
          <p className="font-semibold">Application approved</p>
          <p className="mt-0.5 text-xs text-neutral-500">
            {approver ? (
              <>
                Approved {new Date(approver.createdAt).toLocaleString('en-PH', FORMAT)}
                {approver.actorName ? ` by ${approver.actorName}` : ''}
              </>
            ) : (
              'Approved automatically by the decision rules'
            )}
          </p>
        </div>
      </div>
      <div className="space-y-3 px-4 py-3">
        {rows.length > 0 && (
          <dl className="divide-y divide-neutral-200 rounded-md border border-neutral-200">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-3 py-2">
                <dt className="text-neutral-500">{k}</dt>
                <dd className="font-medium tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {approver?.note && <blockquote className="border-l-2 border-neutral-300 pl-3 italic">“{approver.note}”</blockquote>}
        <p className="text-xs text-neutral-500">{NEXT_STEP[role] ?? 'Next: Loan Operations prepares the booking.'}</p>
      </div>
    </div>
  );
}

'use client';
import { useState, useTransition } from 'react';
import { createRestructure, proposeRestructure } from '@/app/actions';
import { Input, Label, ProblemAlert } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { formatCentavos } from '@/lib/money';
import { MAX_TENOR, MIN_TENOR, previewAmounts, validTenor } from '@/lib/restructure';
import type { ProblemDetails } from '@/lib/types';

/**
 * "Propose restructure" form on the loan page. With a REQUESTED borrower request it proposes terms on that request;
 * otherwise it starts a collector request. The amounts shown are illustrative: the API builds and stores the real
 * preview, and enforces every rule (tenor, one active request, delinquency, role); its refusal is shown inline.
 */
export function ProposeRestructureForm({ loanId, outstandingCentavos, requestId }: { loanId: string; outstandingCentavos: number; requestId?: string }) {
  const [pending, start] = useTransition();
  const [tenor, setTenor] = useState('12');
  const [holiday, setHoliday] = useState(false);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const months = Number(tenor);
  const amounts = tenor.trim() === '' ? null : previewAmounts(outstandingCentavos, months);

  const submit = () =>
    start(async () => {
      setProblem(null);
      setLocalError(null);
      setSaved(false);
      if (tenor.trim() === '' || !validTenor(months)) {
        setLocalError(`Enter a whole number of months from ${MIN_TENOR} to ${MAX_TENOR}.`);
        return;
      }
      if (!requestId && reason.trim() === '') {
        setLocalError('Give a reason for the restructure.');
        return;
      }
      const terms = { tenorMonths: months, holiday };
      const res = requestId ? await proposeRestructure(requestId, terms) : await createRestructure(loanId, { reason: reason.trim(), ...terms });
      if (res.ok) {
        setReason('');
        setSaved(true);
      } else setProblem(res.problem);
    });

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="restructure-tenor">Months to repay</Label>
          <Input id="restructure-tenor" inputMode="numeric" value={tenor} onChange={(e) => setTenor(e.target.value)} />
        </div>
        <label className="flex items-end gap-2 pb-2 text-sm font-medium">
          <input type="checkbox" checked={holiday} onChange={(e) => setHoliday(e.target.checked)} />
          One-month payment holiday
        </label>
      </div>
      {!requestId && (
        <div>
          <Label htmlFor="restructure-reason">Reason</Label>
          <Input id="restructure-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
        </div>
      )}
      <p className="text-sm text-muted-foreground" data-testid="restructure-estimate">
        {amounts
          ? `Outstanding ${formatCentavos(outstandingCentavos)} over ${amounts.count} months: ${formatCentavos(amounts.eachCentavos)} a month${amounts.count > 1 && amounts.lastCentavos !== amounts.eachCentavos ? `, last ${formatCentavos(amounts.lastCentavos)}` : ''}. No interest or fees. First due ${holiday ? '2 months' : '1 month'} from today.`
          : 'Enter the months to see the estimate.'}
      </p>
      {localError && <p role="alert" className="text-sm font-semibold text-danger">{localError}</p>}
      {problem && <ProblemAlert title={problem.title} detail={problem.detail} errors={problem.errors} />}
      {saved && <p role="status" className="text-sm text-muted-foreground">Proposal saved.</p>}
      <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Propose restructure'}</Button>
    </form>
  );
}

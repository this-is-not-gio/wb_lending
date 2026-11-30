'use client';
import { useState, useTransition } from 'react';
import { recordPromise } from '@/app/actions';
import { Input, Label, ProblemAlert } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { pesosToCentavos } from '@/lib/money';
import type { ProblemDetails } from '@/lib/types';

/**
 * "Record promise" form. The page hides it while a promise is OPEN; that is cosmetic only, the API enforces the amount,
 * date and one-open rules, and its refusal is shown inline. The peso amount is parsed as a string, never via floats.
 */
export function RecordPromiseForm({ loanId }: { loanId: string }) {
  const [pending, start] = useTransition();
  const [amount, setAmount] = useState('');
  const [payBy, setPayBy] = useState('');
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const submit = () =>
    start(async () => {
      setProblem(null);
      setLocalError(null);
      setSaved(false);
      let amountCentavos: number;
      try {
        amountCentavos = pesosToCentavos(amount);
      } catch {
        setLocalError('Enter the amount in pesos, for example 1,234.50.');
        return;
      }
      if (!payBy) {
        setLocalError('Choose a pay-by date.');
        return;
      }
      const res = await recordPromise(loanId, { amountCentavos, payBy });
      if (res.ok) {
        setAmount('');
        setPayBy('');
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
          <Label htmlFor="promise-amount">Amount (₱)</Label>
          <Input id="promise-amount" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="promise-pay-by">Pay by</Label>
          <Input id="promise-pay-by" type="date" value={payBy} onChange={(e) => setPayBy(e.target.value)} />
        </div>
      </div>
      {localError && <p role="alert" className="text-sm font-semibold text-danger">{localError}</p>}
      {problem && <ProblemAlert title={problem.title} detail={problem.detail} errors={problem.errors} />}
      {saved && <p role="status" className="text-sm text-muted-foreground">Promise recorded.</p>}
      <Button type="submit" disabled={pending}>{pending ? 'Recording…' : 'Record promise'}</Button>
    </form>
  );
}

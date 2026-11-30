'use client';
import { useState, useTransition } from 'react';
import { recommendWriteOff } from '@/app/actions';
import { Input, Label } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import type { ProblemDetails } from '@/lib/types';
import { RowProblem } from './write-off-panel';

/**
 * "Recommend write-off" on the loan page. The page shows it at 120+ DPD only; that is cosmetic, the API enforces
 * eligibility, the one-live-request rule and the role, and its refusal is shown inline.
 */
export function RecommendWriteOffForm({ loanId }: { loanId: string }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!open) {
    return <Button type="button" variant="outline" onClick={() => setOpen(true)}>Recommend write-off</Button>;
  }
  const submit = () =>
    start(async () => {
      setProblem(null);
      setLocalError(null);
      if (!reason.trim()) {
        setLocalError('Enter a reason for the write-off.');
        return;
      }
      const res = await recommendWriteOff(loanId, reason.trim());
      if (res.ok) {
        setOpen(false);
        setReason('');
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
      <div>
        <Label htmlFor="write-off-reason">Reason for write-off</Label>
        <Input id="write-off-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
      </div>
      {localError && <p role="alert" className="text-sm font-semibold text-danger">{localError}</p>}
      {problem && <RowProblem problem={problem} />}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
        <Button type="submit" variant="destructive" disabled={pending}>{pending ? 'Recommending…' : 'Submit recommendation'}</Button>
      </div>
    </form>
  );
}

'use client';
import { useRef, useState, useTransition } from 'react';
import { recordRecovery } from '@/app/actions';
import { Input, Label } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { IdempotencyKeys, isTransportFailure } from '@/lib/booking';
import { pesosToCentavos } from '@/lib/money';
import type { ProblemDetails } from '@/lib/types';
import { RowProblem } from './write-off-panel';

/**
 * "Record recovery" on a written-off request. Each submit takes a fresh Idempotency-Key (kept only if the call never
 * reached the API, so a retry cannot record the money twice). The API enforces the cap, date and role; refusals show inline.
 * The peso amount is parsed as a string, never via floats.
 */
export function RecordRecoveryForm({ writeOffId }: { writeOffId: string }) {
  const keys = useRef(new IdempotencyKeys()).current;
  const [pending, start] = useTransition();
  const [amount, setAmount] = useState('');
  const [receivedOn, setReceivedOn] = useState('');
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const action = `recovery:${writeOffId}`;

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
      if (!receivedOn) {
        setLocalError('Choose the date the money was received.');
        return;
      }
      const res = await recordRecovery(writeOffId, { amountCentavos, receivedOn, ...(note.trim() ? { note: note.trim() } : {}) }, keys.keyFor(action));
      if (res.ok || !isTransportFailure(res.problem)) keys.settle(action);
      if (res.ok) {
        setAmount('');
        setReceivedOn('');
        setNote('');
        setSaved(true);
      } else setProblem(res.problem);
    });

  return (
    <form
      className="space-y-3"
      aria-label="Record recovery"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor={`recovery-amount-${writeOffId}`}>Amount (₱)</Label>
          <Input id={`recovery-amount-${writeOffId}`} inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div>
          <Label htmlFor={`recovery-date-${writeOffId}`}>Received on</Label>
          <Input id={`recovery-date-${writeOffId}`} type="date" value={receivedOn} onChange={(e) => setReceivedOn(e.target.value)} />
        </div>
        <div>
          <Label htmlFor={`recovery-note-${writeOffId}`}>Note</Label>
          <Input id={`recovery-note-${writeOffId}`} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
      {localError && <p role="alert" className="text-sm font-semibold text-danger">{localError}</p>}
      {problem && <RowProblem problem={problem} />}
      {saved && <p role="status" className="text-sm text-muted-foreground">Recovery recorded.</p>}
      <Button type="submit" disabled={pending}>{pending ? 'Recording…' : 'Record recovery'}</Button>
    </form>
  );
}

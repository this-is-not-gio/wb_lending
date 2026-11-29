'use client';
import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { checkBooking, prepareBooking, setSimulatorMode } from '@/app/actions';
import { Label, ProblemAlert, Textarea } from '@/components/legacy';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { IdempotencyKeys, isTransportFailure } from '@/lib/booking';
import { refusalMessage } from '@/lib/review';
import type { BookingChecklist, BookingRequest, ProblemDetails, Role, SimulatorMode } from '@/lib/types';

export interface BookingActionsProps {
  applicationId: string;
  role: Role;
  status: string;
  bookingRequest: BookingRequest | null;
  simulators: { coreBanking: SimulatorMode; disbursement: SimulatorMode };
  /** From GET /applications/:id. Null/absent: no client-side hint (the API still enforces it on prepare). */
  checklist?: BookingChecklist | null;
}

const MODES: SimulatorMode[] = ['NORMAL', 'OUTAGE', 'TIMEOUT'];

/**
 * The booking actions for one case: prepare (loan ops), confirm, reject and retry (supervisor), and the simulator
 * switches. Used by the case page's Next action card and by the booking screen, so both behave the same.
 * Role gating and the disabled prepare state are cosmetic: the API enforces roles, the checklist, maker-checker
 * and idempotency.
 */
export function BookingActions({ applicationId, role, status, bookingRequest, simulators, checklist = null }: BookingActionsProps) {
  const showPrepare = role === 'LOAN_OPS' && status === 'APPROVED';
  const showCheck = role === 'LOAN_OPS_SUPERVISOR' && status === 'PENDING_CHECKER';
  const showSimulators = showPrepare || showCheck || status === 'PENDING_CHECKER';
  const rejected = status === 'APPROVED' && bookingRequest?.status === 'REJECTED';
  const failed = status === 'PENDING_CHECKER' && Boolean(bookingRequest?.lastError);
  if (!rejected && !failed && !showPrepare && !showCheck && !showSimulators) return null;

  return (
    <div className="space-y-4">
      {rejected && (
        <p className="text-sm text-muted-foreground">
          The last booking was rejected{bookingRequest?.rejectNote ? `: “${bookingRequest.rejectNote}”` : ''}. Loan ops can prepare it again.
        </p>
      )}
      {failed && <ProblemAlert title="Last booking attempt failed" detail={`${bookingRequest?.lastError}. Retry when the service is back.`} />}
      {showPrepare && <PrepareButton applicationId={applicationId} checklist={checklist} />}
      {showCheck && bookingRequest && <CheckButtons applicationId={applicationId} failed={Boolean(bookingRequest.lastError)} />}
      {showSimulators && <SimulatorSwitches simulators={simulators} />}
    </div>
  );
}

/** Runs an API call and keeps the same Idempotency-Key only if the call never reached the API. */
function useBookingAction(keys: IdempotencyKeys) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: string, key: string, call: (key: string) => Promise<{ ok: true } | { ok: false; problem: ProblemDetails }>) =>
    start(async () => {
      setError(null);
      const res = await call(key);
      if (res.ok || !isTransportFailure(res.problem)) keys.settle(action);
      if (res.ok) router.refresh();
      else {
        setError(refusalMessage(res.problem));
        router.refresh(); // a failed confirm still changes the last error and history
      }
    });
  return { pending, error, run };
}

function PrepareButton({ applicationId, checklist }: { applicationId: string; checklist: BookingChecklist | null }) {
  const keys = useRef(new IdempotencyKeys()).current;
  const { pending, error, run } = useBookingAction(keys);
  const blocked = checklist ? !checklist.readyToPrepare : false;
  const failedItems = checklist ? checklist.items.filter((i) => !i.passed && i.code !== 'DIFFERENT_CHECKER') : [];
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold">Prepare booking</h3>
      {error && <ProblemAlert detail={error} />}
      <p className="text-sm text-muted-foreground">Freezes the approved terms and sends them to the supervisor for checking.</p>
      {blocked && (
        <p className="text-sm text-destructive" role="status">
          Complete the checklist first: {failedItems.map((i) => i.label).join(', ')}.
        </p>
      )}
      <div className="flex justify-end">
        <Button
          type="button"
          disabled={pending || blocked}
          onClick={() => run('prepare', keys.keyFor('prepare'), (k) => prepareBooking(applicationId, k))}
        >
          {pending ? 'Preparing…' : 'Prepare booking'}
        </Button>
      </div>
    </div>
  );
}

function CheckButtons({ applicationId, failed }: { applicationId: string; failed: boolean }) {
  const keys = useRef(new IdempotencyKeys()).current;
  const { pending, error, run } = useBookingAction(keys);
  const [note, setNote] = useState('');
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold">Check booking</h3>
      {error && <ProblemAlert detail={error} />}
      <div>
        <Label htmlFor="book-note">Note (required to reject)</Label>
        <Textarea id="book-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {!failed && (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() =>
              run('reject', keys.keyFor('reject'), (k) => checkBooking(applicationId, { action: 'REJECT', note: note.trim() || undefined }, k))
            }
          >
            Reject
          </Button>
        )}
        {failed ? (
          // Retry is a new attempt: it always takes a fresh key.
          <Button type="button" disabled={pending} onClick={() => run('confirm', keys.renew('confirm'), (k) => checkBooking(applicationId, { action: 'CONFIRM' }, k))}>
            {pending ? 'Retrying…' : 'Retry confirm'}
          </Button>
        ) : (
          <Button type="button" disabled={pending} onClick={() => run('confirm', keys.keyFor('confirm'), (k) => checkBooking(applicationId, { action: 'CONFIRM' }, k))}>
            {pending ? 'Confirming…' : 'Confirm and disburse'}
          </Button>
        )}
      </div>
    </div>
  );
}

/** A compact Retry for the exceptions list: always a new attempt, so always a new key (design D7). */
export function RetryButton({ applicationId }: { applicationId: string }) {
  const keys = useRef(new IdempotencyKeys()).current;
  const { pending, error, run } = useBookingAction(keys);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        size="sm"
        disabled={pending}
        onClick={() => run('confirm', keys.renew('confirm'), (k) => checkBooking(applicationId, { action: 'CONFIRM' }, k))}
      >
        {pending ? 'Retrying…' : 'Retry'}
      </Button>
      {error && <span className="max-w-64 text-right text-xs text-destructive">{error}</span>}
    </div>
  );
}

function SimulatorSwitches({ simulators }: { simulators: BookingActionsProps['simulators'] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const set = (service: 'core-banking' | 'disbursement', mode: SimulatorMode) =>
    start(async () => {
      setError(null);
      const res = await setSimulatorMode(service, mode);
      if (res.ok) router.refresh();
      else setError(refusalMessage(res.problem));
    });
  return (
    <div className="space-y-2 border-t border-hairline pt-4">
      <h3 className="text-sm font-semibold">Simulated services (demo)</h3>
      {error && <ProblemAlert detail={error} />}
      <div className="grid gap-4">
        <div>
          <Label htmlFor="sim-core">Core banking</Label>
          <Select value={simulators.coreBanking} disabled={pending} onValueChange={(v) => set('core-banking', v as SimulatorMode)}>
            <SelectTrigger id="sim-core" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{MODES.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="sim-disb">Disbursement</Label>
          <Select value={simulators.disbursement} disabled={pending} onValueChange={(v) => set('disbursement', v as SimulatorMode)}>
            <SelectTrigger id="sim-disb" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{MODES.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}

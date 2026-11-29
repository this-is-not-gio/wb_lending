'use client';
import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { checkBooking, prepareBooking, recommend, setSimulatorMode, takeApproverAction } from '@/app/actions';
import { CaseCard } from '@/components/case/case-card';
import { Input, Label, ProblemAlert, Select, Textarea } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { IdempotencyKeys, isTransportFailure } from '@/lib/booking';
import { formatCentavos, isValidPesoString, pesosToCentavos } from '@/lib/money';
import { canAct, nextActorText } from '@/lib/next-action';
import { previewMonthlyPayment, REASON_LABELS, refusalMessage } from '@/lib/review';
import type { BookingRequest, ProblemDetails, Role, SimulatorMode } from '@/lib/types';

interface Props {
  applicationId: string;
  role: Role;
  status: string;
  grade: string | null;
  requested: { amount: number; tenorMonths: number };
  bookingRequest: BookingRequest | null;
  simulators: { coreBanking: SimulatorMode; disbursement: SimulatorMode };
}

const MODES: SimulatorMode[] = ['NORMAL', 'OUTAGE', 'TIMEOUT'];

/**
 * The actions this role can take at this status. Role gating here is cosmetic: the API enforces roles,
 * authority limits, maker-checker and idempotency. The forms are the former Review and Booking panel forms, unchanged.
 */
export function NextActionCard({ applicationId, role, status, grade, requested, bookingRequest, simulators }: Props) {
  const showOfficerForm = role === 'LOAN_OFFICER' && status === 'REFERRED';
  const showApproverButtons = role === 'APPROVER' && status === 'PENDING_APPROVAL';
  const showPrepare = role === 'LOAN_OPS' && status === 'APPROVED';
  const showCheck = role === 'LOAN_OPS_SUPERVISOR' && status === 'PENDING_CHECKER';
  const showSimulators = showPrepare || showCheck || status === 'PENDING_CHECKER';
  const hasAction = canAct(role, status);

  return (
    <CaseCard title="Next action">
      <div className="space-y-4">
        {!hasAction && (
          <p className="text-sm text-muted-foreground">
            No action for your role at this stage. {nextActorText(status)}
          </p>
        )}
        {status === 'APPROVED' && bookingRequest?.status === 'REJECTED' && (
          <p className="text-sm text-muted-foreground">
            The last booking was rejected{bookingRequest.rejectNote ? `: “${bookingRequest.rejectNote}”` : ''}. Loan ops can prepare it again.
          </p>
        )}
        {status === 'PENDING_CHECKER' && bookingRequest?.lastError && (
          <ProblemAlert title="Last booking attempt failed" detail={`${bookingRequest.lastError}. Retry when the service is back.`} />
        )}
        {showOfficerForm && <RecommendationForm applicationId={applicationId} grade={grade} requested={requested} />}
        {showApproverButtons && <ApproverButtons applicationId={applicationId} />}
        {showPrepare && <PrepareButton applicationId={applicationId} />}
        {showCheck && bookingRequest && <CheckButtons applicationId={applicationId} failed={Boolean(bookingRequest.lastError)} />}
        {showSimulators && <SimulatorSwitches simulators={simulators} />}
      </div>
    </CaseCard>
  );
}

function RecommendationForm({ applicationId, grade, requested }: { applicationId: string; grade: string | null; requested: Props['requested'] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [action, setAction] = useState('COUNTER_OFFER');
  const [reasonCode, setReasonCode] = useState('');
  const [note, setNote] = useState('');
  const [amountPesos, setAmountPesos] = useState('');
  const [tenor, setTenor] = useState(String(requested.tenorMonths));
  const [error, setError] = useState<string | null>(null);

  const counter = action === 'COUNTER_OFFER';
  const amountOk = isValidPesoString(amountPesos);
  const tenorOk = /^\d+$/.test(tenor);
  const preview =
    counter && amountOk && tenorOk ? previewMonthlyPayment(pesosToCentavos(amountPesos), Number(tenor), grade) : null;

  const submit = () =>
    start(async () => {
      setError(null);
      if (counter && (!amountOk || !tenorOk)) {
        setError('Enter a counter-offer amount in pesos and a whole number of months.');
        return;
      }
      const res = await recommend(applicationId, {
        action,
        reasonCode: reasonCode || undefined,
        note: note.trim() || undefined,
        ...(counter ? { amount: pesosToCentavos(amountPesos), tenorMonths: Number(tenor) } : {}),
      });
      if (res.ok) router.refresh();
      else setError(refusalMessage(res.problem));
    });

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold">Recommend an outcome</h3>
      {error && <ProblemAlert detail={error} />}
      <div className="grid gap-4">
        <div>
          <Label htmlFor="rec-action">Recommendation</Label>
          <Select id="rec-action" value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="APPROVE">Approve as requested</option>
            <option value="COUNTER_OFFER">Counter-offer</option>
            <option value="DECLINE">Decline</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="rec-reason">Reason</Label>
          <Select id="rec-reason" value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}>
            <option value="">Select a reason…</option>
            {Object.entries(REASON_LABELS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </Select>
        </div>
        {counter && (
          <>
            <div>
              <Label htmlFor="rec-amount">Counter-offer amount (₱)</Label>
              <Input id="rec-amount" inputMode="decimal" placeholder="120000.00" value={amountPesos} onChange={(e) => setAmountPesos(e.target.value)} />
              <p className="mt-1 text-xs text-muted-foreground">At most the requested {formatCentavos(requested.amount)}.</p>
            </div>
            <div>
              <Label htmlFor="rec-tenor">Tenor (months)</Label>
              <Input id="rec-tenor" inputMode="numeric" value={tenor} onChange={(e) => setTenor(e.target.value)} />
            </div>
          </>
        )}
      </div>
      {counter && (
        <p className="text-sm">
          Monthly payment preview: <span className="font-semibold tabular-nums">{preview == null ? '—' : formatCentavos(preview)}</span>
          {grade == null && <span className="text-xs text-muted-foreground"> (no grade, so no preview)</span>}
        </p>
      )}
      <div>
        <Label htmlFor="rec-note">Note {reasonCode === 'RR_OTHER' ? '(required)' : '(optional)'}</Label>
        <Textarea id="rec-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="flex justify-end">
        <Button type="button" onClick={submit} disabled={pending}>{pending ? 'Submitting…' : 'Submit recommendation'}</Button>
      </div>
    </div>
  );
}

function ApproverButtons({ applicationId }: { applicationId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const run = (action: 'APPROVE' | 'DECLINE' | 'RETURN') =>
    start(async () => {
      setError(null);
      const res = await takeApproverAction(applicationId, { action, note: note.trim() || undefined });
      if (res.ok) router.refresh();
      else setError(refusalMessage(res.problem));
    });

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold">Decision on the recommendation</h3>
      {error && <ProblemAlert detail={error} />}
      <div>
        <Label htmlFor="appr-note">Note (required to return)</Label>
        <Textarea id="appr-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={() => run('RETURN')}>Return to officer</Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => run('DECLINE')}>Decline</Button>
        <Button type="button" disabled={pending} onClick={() => run('APPROVE')}>Approve</Button>
      </div>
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

function PrepareButton({ applicationId }: { applicationId: string }) {
  const keys = useRef(new IdempotencyKeys()).current;
  const { pending, error, run } = useBookingAction(keys);
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold">Prepare booking</h3>
      {error && <ProblemAlert detail={error} />}
      <p className="text-sm text-muted-foreground">Freezes the approved terms and sends them to the supervisor for checking.</p>
      <div className="flex justify-end">
        <Button type="button" disabled={pending} onClick={() => run('prepare', keys.keyFor('prepare'), (k) => prepareBooking(applicationId, k))}>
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

function SimulatorSwitches({ simulators }: { simulators: Props['simulators'] }) {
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
          <Select id="sim-core" value={simulators.coreBanking} disabled={pending} onChange={(e) => set('core-banking', e.target.value as SimulatorMode)}>
            {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="sim-disb">Disbursement</Label>
          <Select id="sim-disb" value={simulators.disbursement} disabled={pending} onChange={(e) => set('disbursement', e.target.value as SimulatorMode)}>
            {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
          </Select>
        </div>
      </div>
    </div>
  );
}

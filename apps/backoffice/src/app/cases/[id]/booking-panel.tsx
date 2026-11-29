'use client';
import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { checkBooking, prepareBooking, setSimulatorMode } from '../../actions';
import { Card, Facts, Label, ProblemAlert, Select, Textarea } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { Mono } from '@/components/typography';
import { IdempotencyKeys, isTransportFailure, scheduleRows } from '@/lib/booking';
import { formatCentavos } from '@/lib/money';
import { refusalMessage } from '@/lib/review';
import type {
  BookingRequest, DisbursementView, InstallmentView, LoanAccount, ProblemDetails, Role, SimulatorMode,
} from '@/lib/types';

interface Props {
  applicationId: string;
  role: Role;
  status: string;
  bookingRequest: BookingRequest | null;
  loanAccount: LoanAccount | null;
  schedule: InstallmentView[];
  disbursement: DisbursementView | null;
  simulators: { coreBanking: SimulatorMode; disbursement: SimulatorMode };
}

const MODES: SimulatorMode[] = ['NORMAL', 'OUTAGE', 'TIMEOUT'];

/** Role gating here is cosmetic: the API enforces roles, maker-checker and idempotency. */
export function BookingPanel({ applicationId, role, status, bookingRequest, loanAccount, schedule, disbursement, simulators }: Props) {
  const showPrepare = role === 'LOAN_OPS' && status === 'APPROVED';
  const showCheck = role === 'LOAN_OPS_SUPERVISOR' && status === 'PENDING_CHECKER';
  const relevant = showPrepare || showCheck || bookingRequest || loanAccount || status === 'PENDING_CHECKER';
  if (!relevant) return null;

  return (
    <Card title="Booking">
      <div className="space-y-5">
        {bookingRequest && bookingRequest.status !== 'REJECTED' && (
          <Facts items={[
            ['Booking amount', formatCentavos(bookingRequest.amount)],
            ['Tenor', `${bookingRequest.tenorMonths} months`],
            ['Grade', bookingRequest.grade],
            ['Monthly rate', `${(bookingRequest.monthlyRateBps / 100).toFixed(2)}%`],
            ['Total interest', formatCentavos(bookingRequest.totalInterestCentavos)],
            ['Processing fee', formatCentavos(bookingRequest.processingFeeCentavos)],
            ['Total repayable', formatCentavos(bookingRequest.totalRepayableCentavos)],
            ['First due date', bookingRequest.firstDueDate],
            ['Request status', bookingRequest.status],
          ]} />
        )}
        {status === 'APPROVED' && bookingRequest?.status === 'REJECTED' && (
          <p className="text-sm text-slate-600">
            The last booking was rejected{bookingRequest.rejectNote ? `: “${bookingRequest.rejectNote}”` : ''}. Loan ops can prepare it again.
          </p>
        )}
        {status === 'PENDING_CHECKER' && bookingRequest?.lastError && (
          <ProblemAlert title="Last booking attempt failed" detail={`${bookingRequest.lastError}. Retry when the service is back.`} />
        )}
        {showPrepare && <PrepareButton applicationId={applicationId} />}
        {showCheck && bookingRequest && <CheckButtons applicationId={applicationId} failed={Boolean(bookingRequest.lastError)} />}
        {(showPrepare || showCheck || status === 'PENDING_CHECKER') && (
          <SimulatorSwitches simulators={simulators} />
        )}
        {loanAccount && (
          <div className="space-y-3 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold">Loan account</h3>
            <Facts items={[
              ['Account number', <Mono key="acct">{loanAccount.accountNumber}</Mono>],
              ['Principal', formatCentavos(loanAccount.principalCentavos)],
              ['Total repayable', formatCentavos(loanAccount.totalRepayableCentavos)],
              ['First due date', loanAccount.firstDueDate],
              ['Disbursement reference', disbursement ? <Mono key="disb">{disbursement.reference}</Mono> : 'Not yet disbursed'],
              ['Net disbursed', disbursement ? formatCentavos(disbursement.amountCentavos) : '—'],
            ]} />
            <ScheduleTable schedule={schedule} />
          </div>
        )}
      </div>
    </Card>
  );
}

function ScheduleTable({ schedule }: { schedule: InstallmentView[] }) {
  const rows = scheduleRows(schedule);
  return (
    <div className="max-h-96 overflow-auto rounded-md border border-slate-200">
      <table className="w-full text-sm" aria-label="Repayment schedule">
        <thead className="sticky top-0 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2">#</th>
            <th className="px-3 py-2">Due</th>
            <th className="px-3 py-2 text-right">Principal</th>
            <th className="px-3 py-2 text-right">Interest</th>
            <th className="px-3 py-2 text-right">Installment</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((r) => (
            <tr key={r.number} className="border-t border-slate-100">
              <td className="px-3 py-1.5">{r.number}</td>
              <td className="px-3 py-1.5">{r.dueDate}</td>
              <td className="px-3 py-1.5 text-right">{r.principal}</td>
              <td className="px-3 py-1.5 text-right">{r.interest}</td>
              <td className="px-3 py-1.5 text-right font-medium">{r.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
    <div className="space-y-3 border-t border-slate-200 pt-4">
      <h3 className="text-sm font-semibold">Prepare booking</h3>
      {error && <ProblemAlert detail={error} />}
      <p className="text-sm text-slate-600">Freezes the approved terms and sends them to the supervisor for checking.</p>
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
    <div className="space-y-3 border-t border-slate-200 pt-4">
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
    <div className="space-y-2 border-t border-slate-200 pt-4">
      <h3 className="text-sm font-semibold">Simulated services (demo)</h3>
      {error && <ProblemAlert detail={error} />}
      <div className="grid gap-4 sm:grid-cols-2">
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

'use client';
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { checkBooking, prepareBooking } from '@/app/actions';
import { ProblemAlert } from '@/components/legacy';
import { Mono } from '@/components/typography';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CheckCircle2 } from 'lucide-react';
import { IdempotencyKeys, hasBookingAction, isTransportFailure, sessionKeyStore } from '@/lib/booking';
import { formatCentavos } from '@/lib/money';
import { refusalMessage } from '@/lib/review';
import type { ApprovedTerms, BookingChecklist, BookingRequest, ProblemDetails, Role } from '@/lib/types';

export interface BookingActionsProps {
  applicationId: string;
  role: Role;
  status: string;
  bookingRequest: BookingRequest | null;
  /** From GET /applications/:id. Null/absent: no client-side hint (the API still enforces it on prepare). */
  checklist?: BookingChecklist | null;
  /** The approved terms, shown in the prepare confirmation. Absent: the confirmation lists no terms. */
  approvedTerms?: ApprovedTerms | null;
  /** The supervisor's check (confirm and disburse) lives on the Booking screen; the case page passes true to leave it out. */
  hideCheck?: boolean;
  /** Extra buttons (e.g. Open case) grouped with the action buttons, to their left. */
  leading?: ReactNode;
}

/**
 * The booking actions for one case: prepare (loan ops), confirm, reject and retry (supervisor). Used by the case page's Next action card and by the booking screen, so both behave the same.
 * Role gating and the disabled prepare state are cosmetic: the API enforces roles, the checklist, maker-checker
 * and idempotency.
 */
export function BookingActions({ applicationId, role, status, bookingRequest, checklist = null, approvedTerms = null, hideCheck = false, leading = null }: BookingActionsProps) {
  const showPrepare = role === 'LOAN_OPS' && status === 'SIGNED';
  const showCheck = !hideCheck && role === 'LOAN_OPS_SUPERVISOR' && status === 'PENDING_CHECKER';
  const rejected = status === 'SIGNED' && bookingRequest?.status === 'REJECTED';
  const failed = status === 'PENDING_CHECKER' && Boolean(bookingRequest?.lastError);
  if (!rejected && !failed && !showPrepare && !showCheck) return null;

  return (
    <div className="space-y-4">
      {rejected && (
        <p className="text-sm text-muted-foreground">
          The last booking was rejected{bookingRequest?.rejectNote ? `: “${bookingRequest.rejectNote}”` : ''}. Loan ops can prepare it again.
        </p>
      )}
      {failed && <ProblemAlert title="Last booking attempt failed" detail={retryHint(bookingRequest?.lastError)} />}
      {showPrepare && <PrepareButton applicationId={applicationId} checklist={checklist} terms={approvedTerms} leading={leading} />}
      {showCheck && bookingRequest && <CheckButtons applicationId={applicationId} failed={Boolean(bookingRequest.lastError)} leading={leading} />}
      {!showPrepare && !(showCheck && bookingRequest) && leading && <div className="flex justify-end gap-2">{leading}</div>}
    </div>
  );
}

/** "core banking unavailable" -> "Core banking unavailable: retry when restored". Services are switched on the Integrations screen. */
function retryHint(lastError: string | null | undefined): string {
  const reason = (lastError ?? 'The service is unavailable').replace(/\.$/, '');
  return `${reason.charAt(0).toUpperCase()}${reason.slice(1)}: retry when restored`;
}

/** Runs an API call and keeps the same Idempotency-Key only if the call never reached the API. */
function useBookingAction(keys: IdempotencyKeys, redirectTo?: string) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: string, key: string, call: (key: string) => Promise<{ ok: true } | { ok: false; problem: ProblemDetails }>) =>
    start(async () => {
      setError(null);
      const res = await call(key);
      if (res.ok || !isTransportFailure(res.problem)) keys.settle(action);
      if (res.ok) {
        if (redirectTo) router.push(redirectTo);
        router.refresh();
      } else {
        setError(refusalMessage(res.problem));
        router.refresh(); // a failed confirm still changes the last error and history
      }
    });
  return { pending, error, run };
}

/** Loan ops' step: confirm the approved terms, then freeze them and send them to the supervisor. */
function PrepareButton({ applicationId, checklist, terms, leading }: { applicationId: string; checklist: BookingChecklist | null; terms: ApprovedTerms | null; leading: ReactNode }) {
  const keys = useRef(new IdempotencyKeys()).current;
  // Once prepared the case waits for the supervisor, so loan ops lands on the booking screen with this case selected.
  const { pending, error, run } = useBookingAction(keys, `/booking?case=${applicationId}`);
  const [open, setOpen] = useState(false);
  const blocked = checklist ? !checklist.readyToPrepare : false;
  const failedItems = checklist ? checklist.items.filter((i) => !i.passed && i.code !== 'DIFFERENT_CHECKER') : [];
  const rows: [string, string][] = terms
    ? [
        ['Amount', formatCentavos(terms.amount)],
        ['Term', `${terms.tenorMonths} months`],
        ['Monthly payment', formatCentavos(terms.monthlyPaymentCentavos)],
      ]
    : [];
  return (
    <div className="space-y-3">
      {error && <ProblemAlert detail={error} />}
      {blocked && (
        <p className="text-sm text-danger" role="status">
          Complete the checklist first: {failedItems.map((i) => i.label).join(', ')}.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {leading}
        <Button type="button" className="ml-auto" disabled={pending || blocked} onClick={() => setOpen(true)}>Prepare booking</Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader icon={<CheckCircle2 />}>
            <DialogTitle>Prepare this booking?</DialogTitle>
            <DialogDescription>The approved terms are frozen and sent to the supervisor for checking.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {rows.length > 0 && (
              <dl className="divide-y rounded-md border text-sm" data-testid="prepare-summary">
                {rows.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 px-3 py-2">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="font-medium tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
              <li>The application moves to Pending checker. A different person must confirm it (maker-checker).</li>
              <li>Repeating this request returns the same booking; it is never booked twice.</li>
            </ul>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
            <Button
              type="button"
              disabled={pending}
              onClick={() => { run('prepare', keys.keyFor('prepare'), (k) => prepareBooking(applicationId, k)); setOpen(false); }}
            >
              {pending ? 'Preparing…' : 'Confirm and send for checking'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CheckButtons({ applicationId, failed, leading }: { applicationId: string; failed: boolean; leading: ReactNode }) {
  // The key is kept per application for the browser session, so the case page callout shows the same one.
  const keys = useRef(new IdempotencyKeys(undefined, typeof window === 'undefined' ? null : sessionKeyStore(applicationId))).current;
  const { pending, error, run } = useBookingAction(keys);
  // Shown so the supervisor can see the key this confirmation is sent with. Set after mount: a random key in the
  // first render would differ between the server and the browser.
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => setKey(keys.keyFor('confirm')), [keys, pending, failed]);
  return (
    <div className="space-y-3">
      {error && <ProblemAlert detail={error} />}
      {key && (
        <p className="text-xs text-muted-foreground" data-testid="idempotency-key">
          Idempotency key: <Mono className="break-all text-foreground">{key}</Mono>
          <span className="block">Repeating this confirmation with the same key returns the original result; the loan is never disbursed twice.</span>
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {leading}
        {failed ? (
          // Retry is a new attempt: it always takes a fresh key.
          <Button type="button" className="ml-auto" disabled={pending} onClick={() => run('confirm', keys.renew('confirm'), (k) => checkBooking(applicationId, { action: 'CONFIRM' }, k))}>
            {pending ? 'Retrying…' : 'Retry confirm'}
          </Button>
        ) : (
          <Button type="button" className="ml-auto" disabled={pending} onClick={() => run('confirm', keys.keyFor('confirm'), (k) => checkBooking(applicationId, { action: 'CONFIRM' }, k))}>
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
      {error && <span className="max-w-64 text-right text-xs text-danger">{error}</span>}
    </div>
  );
}

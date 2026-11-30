'use client';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Send, Hourglass, BadgeCheck, ClipboardCheck } from 'lucide-react';
import { sendOffer } from '@/app/actions';
import { ProblemAlert } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { Mono } from '@/components/typography';
import { IdempotencyKeys, sessionKeyStore } from '@/lib/booking';
import { PORTAL_URL } from '@/lib/config';
import { refusalMessage } from '@/lib/review';

const FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' };

/** "Send offer to borrower" for an approver on an APPROVED case. Cosmetic gating: the API enforces the role and status. */
export function SendOfferAction({ applicationId }: { applicationId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const send = () =>
    start(async () => {
      setError(null);
      const res = await sendOffer(applicationId);
      if (res.ok) {
        router.refresh();
        return;
      }
      // 409: the case moved on before the click. Say so and refresh so the card shows the real state.
      setError(res.problem.status === 409 ? 'This case can no longer be sent. It has already moved on.' : refusalMessage(res.problem));
      if (res.problem.status === 409) router.refresh();
    });

  return (
    <div className="space-y-3" data-testid="send-offer">
      {error && <ProblemAlert detail={error} />}
      <p className="text-sm text-muted-foreground">Endorse the approved terms to the borrower. The case is then held until they accept or decline.</p>
      <div className="flex justify-end">
        <Button type="button" disabled={pending} onClick={send}>
          <Send aria-hidden /> {pending ? 'Sending…' : 'Send offer to borrower'}
        </Button>
      </div>
    </div>
  );
}

/** Read-only banner while the offer is with the borrower. Staff cannot accept, decline or sign for them. */
export function OfferHeldBanner({ applicationId, status, sentAt, acceptedAt = null }: { applicationId: string; status: string; sentAt: string | null; acceptedAt?: string | null }) {
  const accepted = status === 'OFFER_ACCEPTED';
  return (
    <div role="status" className="overflow-hidden rounded-lg border border-neutral-200 bg-white text-sm text-neutral-900" data-testid="offer-held-banner">
      <div className="flex items-start gap-3 border-b border-neutral-200 bg-neutral-100 px-4 py-3">
        <Hourglass className="mt-0.5 size-5 shrink-0 text-info" aria-hidden />
        <div>
          <p className="font-semibold">Offer sent, waiting for the borrower</p>
          <p className="mt-0.5 text-xs text-neutral-500">{sentAt ? `Sent ${new Date(sentAt).toLocaleString('en-PH', FORMAT)}` : 'Sent'}. No expiry: the case is held until the borrower acts.</p>
        </div>
      </div>
      <div className="space-y-2 px-4 py-3">
        <p>{accepted ? `The borrower accepted the offer${acceptedAt ? ` on ${new Date(acceptedAt).toLocaleString('en-PH', FORMAT)}` : ''} and must now sign the agreement.` : 'The borrower must accept or decline the offer in the portal.'}</p>
        <p className="text-xs text-neutral-500">Booking stays unavailable until the agreement is signed.</p>
        <a className="text-xs underline" href={`${PORTAL_URL}/applications/${encodeURIComponent(applicationId)}`} target="_blank" rel="noreferrer">
          Open the borrower portal (demo)
        </a>
      </div>
    </div>
  );
}

/**
 * Shown on a SIGNED case: the borrower accepted the offer and acknowledged it by signing the agreement,
 * so the case is ready for booking. Read only; staff never accept or sign for the borrower.
 */
export function OfferAcknowledgedCallout({ borrowerName = null, acceptedAt, signedAt }: { borrowerName?: string | null; acceptedAt: string | null; signedAt: string | null }) {
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-PH', FORMAT) : null);
  const rows: [string, string][] = [
    ['Offer accepted', when(acceptedAt) ?? 'Recorded'],
    ['Agreement signed', when(signedAt) ?? 'Recorded'],
  ];
  return (
    <div role="status" className="overflow-hidden rounded-lg border border-neutral-200 bg-white text-sm text-neutral-900" data-testid="offer-acknowledged">
      <div className="flex items-start gap-3 border-b border-neutral-200 bg-neutral-100 px-4 py-3">
        <BadgeCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
        <div>
          <p className="font-semibold">Offer accepted and acknowledged</p>
          <p className="mt-0.5 text-xs text-neutral-500">{borrowerName ? `${borrowerName} accepted the offer and signed the agreement.` : 'The borrower accepted the offer and signed the agreement.'}</p>
        </div>
      </div>
      <div className="space-y-3 px-4 py-3">
        <dl className="divide-y divide-neutral-200 rounded-md border border-neutral-200">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 px-3 py-2">
              <dt className="text-neutral-500">{k}</dt>
              <dd className="font-medium tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-neutral-500">The borrower complied with every step of the offer. This case is ready for booking.</p>
      </div>
    </div>
  );
}

/**
 * Shown on a PENDING_CHECKER case: loan ops already created the booking, and it now waits for the supervisor to check and disburse.
 * The check itself happens on the Booking screen, so this links there.
 */
export function BookingPreparedCallout({ applicationId, preparedBy = null, preparedAt, showLink }: { applicationId: string; preparedBy?: string | null; preparedAt: string | null; showLink: boolean }) {
  const when = preparedAt ? new Date(preparedAt).toLocaleString('en-PH', FORMAT) : null;
  // The same pending key the Booking screen sends with the confirmation. Read after mount: it is random and lives in the browser.
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => setKey(new IdempotencyKeys(undefined, sessionKeyStore(applicationId)).keyFor('confirm')), [applicationId]);
  return (
    <div role="status" className="overflow-hidden rounded-lg border border-neutral-200 bg-white text-sm text-neutral-900" data-testid="booking-prepared">
      <div className="flex items-start gap-3 bg-neutral-100 px-4 py-3">
        <ClipboardCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Booking created, ready for checking and disbursement</p>
          <p className="mt-0.5 text-xs text-neutral-500">
            {preparedBy ?? 'Loan ops'} already created the booking{when ? ` on ${when}` : ''}. A supervisor now checks it and disburses the loan.
          </p>
        </div>
      </div>
      {key && (
        <p className="border-t border-neutral-200 px-4 py-3 text-xs text-neutral-500" data-testid="booking-key">
          Idempotency key: <Mono className="break-all text-neutral-900">{key}</Mono>
        </p>
      )}
      {showLink && (
        <div className="flex justify-end border-t border-neutral-200 px-4 py-3">
          <Button asChild size="sm">
            <Link href={`/booking?case=${encodeURIComponent(applicationId)}`}>Go to booking</Link>
          </Button>
        </div>
      )}
    </div>
  );
}

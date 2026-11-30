'use client';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { takeApproverAction } from '@/app/actions';
import { BookingActions } from '@/components/booking/booking-actions';
import { OfficerActions } from '@/components/case/officer-actions';
import { ReviewCallout } from '@/components/case/recommendation-sent';
import { CaseCard } from '@/components/case/case-card';
import { CaseFooterActions, InformationRequestSent } from '@/components/case/info-request-actions';
import { RouteToCommittee } from '@/components/case/route-to-committee';
import { Label, ProblemAlert, Textarea } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogLabel, DialogTitle } from '@/components/ui/dialog';
import { CheckCircle2, Undo2 } from 'lucide-react';
import { canAct, nextActorText } from '@/lib/next-action';
import { refusalMessage } from '@/lib/review';
import { formatCentavos } from '@/lib/money';
import { BookingPreparedCallout, OfferAcknowledgedCallout, OfferHeldBanner, SendOfferAction } from '@/components/case/offer-step';
import { ApprovedCallout } from '@/components/case/approved-callout';
import type { ApprovedTerms, BookingChecklist, BookingRequest, OfficerOption, OpenInformationRequest, ProblemDetails, ReviewAction, Role } from '@/lib/types';

interface Props {
  applicationId: string;
  role: Role;
  status: string;
  grade: string | null;
  score?: number | null;
  requested: { amount: number; tenorMonths: number };
  bookingRequest: BookingRequest | null;
  /** Booking checklist from GET /applications/:id; drives the prepare button state. */
  bookingChecklist?: BookingChecklist | null;
  /** Draft credit memo text for the officer's memo button. */
  creditMemo?: string;
  /** The OPEN information request on an INFO_REQUESTED case. */
  openInformationRequest?: OpenInformationRequest | null;
  /** Informational only: who the case was last reassigned to. */
  assignedOfficer?: { id: string; name: string | null } | null;
  /** Loan officers for the Reassign picker. */
  officers?: OfficerOption[];
  /** Needed documents not on file yet; the request form offers these. */
  documentOptions?: string[];
  /** The latest review action (the officer's recommendation, or the approver's return). */
  latestReview?: ReviewAction | null;
  /** The terms the application was approved on (APPROVED and later). */
  approvedTerms?: ApprovedTerms | null;
  /** Votes so far on a case waiting for credit committee. */
  committee?: { approvals: number; quorum: number } | null;
  /** Why approval is on hold (AML screening); cosmetic, the API refuses the approval anyway. */
  approveBlocked?: string | null;
  /** When the offer was sent (the OFFER_SENT history row). */
  offerSentAt?: string | null;
  /** When the borrower accepted, and when they signed (the OFFER_ACCEPTED and SIGNED history rows). */
  offerAcceptedAt?: string | null;
  signedAt?: string | null;
  /** Borrower's name, for the acknowledgement line. */
  borrowerName?: string | null;
  /** Who prepared the booking and when (the PENDING_CHECKER history row). */
  bookingPreparedBy?: string | null;
  bookingPreparedAt?: string | null;
}

/**
 * The actions this role can take at this status. Role gating here is cosmetic: the API enforces roles,
 * authority limits, maker-checker and idempotency. The forms are the former Review and Booking panel forms, unchanged.
 */
export function NextActionCard({
  applicationId, role, status, grade, score = null, requested, bookingRequest, bookingChecklist = null, creditMemo = '',
  openInformationRequest = null, assignedOfficer = null, officers = [], documentOptions = [], latestReview = null, approvedTerms = null, committee = null,
  approveBlocked = null, offerSentAt = null, offerAcceptedAt = null, signedAt = null, borrowerName = null,
  bookingPreparedBy = null, bookingPreparedAt = null,
}: Props) {
  // Every role sees the last review step: the recommendation waiting for approval, or the approver's return of the case.
  const showReview =
    latestReview !== null &&
    ((status === 'PENDING_APPROVAL' && latestReview.kind === 'RECOMMENDATION') ||
      (status === 'REFERRED' && latestReview.kind === 'APPROVAL' && latestReview.action === 'RETURN'));
  const showOfficerForm = role === 'LOAN_OFFICER' && status === 'REFERRED';
  const showRequestSent = role === 'LOAN_OFFICER' && status === 'INFO_REQUESTED';
  // Withdraw and Reassign are for the loan officer while the case is with them (cosmetic: the API enforces role and status).
  const showFooter = role === 'LOAN_OFFICER' && (status === 'REFERRED' || status === 'INFO_REQUESTED');
  const showApproverButtons = role === 'APPROVER' && status === 'PENDING_APPROVAL';
  const showCommittee = status === 'PENDING_COMMITTEE' && committee !== null;
  const hasAction = canAct(role, status) && !(status === 'PENDING_COMMITTEE' && role !== 'APPROVER');

  return (
    <CaseCard
      title="Next action"
      footer={showFooter ? <CaseFooterActions applicationId={applicationId} assignedOfficer={assignedOfficer} officers={officers} /> : undefined}
    >
      <div className="space-y-4">
        {showReview && <ReviewCallout review={latestReview} role={role} />}
        {status === 'APPROVED' && <ApprovedCallout approval={latestReview} terms={approvedTerms} role={role} />}
        {status === 'APPROVED' && role === 'APPROVER' && <SendOfferAction applicationId={applicationId} />}
        {status === 'APPROVED' && role !== 'APPROVER' && <p className="text-sm text-muted-foreground">An approver acts next: send the offer to the borrower.</p>}
        {(status === 'OFFER_SENT' || status === 'OFFER_ACCEPTED') && <OfferHeldBanner applicationId={applicationId} status={status} sentAt={offerSentAt} acceptedAt={offerAcceptedAt} />}
        {status === 'SIGNED' && <OfferAcknowledgedCallout borrowerName={borrowerName} acceptedAt={offerAcceptedAt} signedAt={signedAt} />}
        {status === 'PENDING_CHECKER' && (
          <BookingPreparedCallout applicationId={applicationId} preparedBy={bookingPreparedBy} preparedAt={bookingPreparedAt} showLink={role === 'LOAN_OPS' || role === 'LOAN_OPS_SUPERVISOR'} />
        )}
        {!hasAction && !showReview && status !== 'APPROVED' && status !== 'OFFER_SENT' && status !== 'OFFER_ACCEPTED' && (
          <p className="text-sm text-muted-foreground">
            No action for your role at this stage. {nextActorText(status)}
          </p>
        )}
        {showRequestSent && <InformationRequestSent applicationId={applicationId} request={openInformationRequest} />}
        {showOfficerForm && <OfficerActions applicationId={applicationId} grade={grade} score={score} requested={requested} creditMemo={creditMemo} documentOptions={documentOptions} />}
        {showCommittee && <CommitteeSummary applicationId={applicationId} committee={committee} canOpen={role === 'APPROVER'} />}
        {showApproverButtons && <ApproverButtons applicationId={applicationId} requested={requested} grade={grade} score={score} review={latestReview} approveBlocked={approveBlocked} />}
        <BookingActions applicationId={applicationId} role={role} status={status} bookingRequest={bookingRequest} checklist={bookingChecklist} approvedTerms={approvedTerms} hideCheck />
      </div>
    </CaseCard>
  );
}

function CommitteeSummary({ applicationId, committee, canOpen }: { applicationId: string; committee: { approvals: number; quorum: number }; canOpen: boolean }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">Credit committee: {committee.approvals} of {committee.quorum} approvals</h3>
      <p className="text-sm text-muted-foreground">Committee members are voting on this case.</p>
      {canOpen && (
        <Button asChild variant="outline">
          <Link href={`/committee?case=${applicationId}`}>Open committee</Link>
        </Button>
      )}
    </div>
  );
}

const RECOMMENDED_LABEL: Record<string, string> = { APPROVE: 'Approve', DECLINE: 'Decline', COUNTER_OFFER: 'Counter offer' };

function ApproverButtons({ applicationId, requested, grade, score, review, approveBlocked = null }: {
  applicationId: string;
  approveBlocked?: string | null;
  requested: { amount: number; tenorMonths: number };
  grade: string | null;
  score: number | null;
  review: ReviewAction | null;
}) {
  // A counter offer changes the terms; otherwise the requested terms stand.
  const counter = review?.kind === 'RECOMMENDATION' && review.action === 'COUNTER_OFFER' && review.amountCentavos != null && review.tenorMonths != null ? review : null;
  const terms = counter ? { amount: counter.amountCentavos as number, tenorMonths: counter.tenorMonths as number } : requested;
  const recommended = review?.kind === 'RECOMMENDATION' ? RECOMMENDED_LABEL[review.action] ?? review.action : null;
  const rows: [string, string][] = [
    [counter ? 'Counter-offer amount' : 'Amount', formatCentavos(terms.amount)],
    ['Term', `${terms.tenorMonths} months`],
    ...(grade ? [['Risk grade', score != null ? `${grade} · score ${score}` : grade] as [string, string]] : []),
    ...(recommended ? [['Officer recommended', recommended] as [string, string]] : []),
  ];
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState('');
  const [returning, setReturning] = useState(false);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [breach, setBreach] = useState(false);

  const run = (action: 'APPROVE' | 'DECLINE' | 'RETURN', withNote?: string) =>
    start(async () => {
      setError(null);
      setBreach(false);
      const res = await takeApproverAction(applicationId, { action, note: withNote || undefined });
      if (res.ok) {
        setReturning(false);
        setApproving(false);
        router.refresh();
      } else {
        // Close the confirmation so the refusal (and any route-to-committee offer) shows on the card.
        setApproving(false);
        setError(refusalMessage(res.problem));
        // An authority breach is the one refusal a committee can resolve.
        setBreach(res.problem.type === '/problems/authority-breach');
      }
    });

  return (
    <div className="space-y-3">
      {error && <ProblemAlert detail={error} />}
      {breach && <RouteToCommittee applicationId={applicationId} />}
      {approveBlocked && <p className="text-sm text-muted-foreground" data-testid="approve-blocked">{approveBlocked}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" disabled={pending || approveBlocked !== null} title={approveBlocked ?? undefined} onClick={() => setApproving(true)}>Approve</Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => setReturning(true)}>Return to officer</Button>
        <Button type="button" variant="destructive" disabled={pending} onClick={() => run('DECLINE')}>Decline</Button>
      </div>
      <Dialog open={approving} onOpenChange={setApproving}>
        <DialogContent>
          <DialogHeader icon={<CheckCircle2 />}>
            <DialogTitle>Approve this application?</DialogTitle>
            <DialogDescription>Check the terms below. Once confirmed, the decision is final for this review.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <dl className="divide-y rounded-md border text-sm" data-testid="approve-summary">
              {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-3 py-2">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="font-medium tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
              <li>The application moves to Approved. An approver then sends the offer to the borrower.</li>
              <li>Your name and this decision are recorded in the activity history.</li>
              <li>If anything looks off, cancel and use Return to officer instead.</li>
            </ul>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
            <Button type="button" disabled={pending} onClick={() => run('APPROVE')}>{pending ? 'Approving…' : 'Confirm approval'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* The API requires a note to return a case, so Return asks for it here rather than on the card. */}
      <Dialog open={returning} onOpenChange={setReturning}>
        <DialogContent>
          <DialogHeader icon={<Undo2 />}>
            <DialogTitle>Return to officer</DialogTitle>
            <DialogDescription>Tell the loan officer what to look at again.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div>
              <DialogLabel htmlFor="return-note">Note (required)</DialogLabel>
              <Textarea id="return-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
            <Button type="button" disabled={pending || note.trim().length === 0} onClick={() => run('RETURN', note.trim())}>
              {pending ? 'Returning…' : 'Return to officer'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { takeApproverAction } from '@/app/actions';
import { BookingActions } from '@/components/booking/booking-actions';
import { OfficerActions } from '@/components/case/officer-actions';
import { CaseCard } from '@/components/case/case-card';
import { Label, ProblemAlert, Textarea } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { canAct, nextActorText } from '@/lib/next-action';
import { refusalMessage } from '@/lib/review';
import type { BookingChecklist, BookingRequest, Role, SimulatorMode } from '@/lib/types';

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
  simulators: { coreBanking: SimulatorMode; disbursement: SimulatorMode };
  /** Draft credit memo text for the officer's memo button. */
  creditMemo?: string;
}

/**
 * The actions this role can take at this status. Role gating here is cosmetic: the API enforces roles,
 * authority limits, maker-checker and idempotency. The forms are the former Review and Booking panel forms, unchanged.
 */
export function NextActionCard({ applicationId, role, status, grade, score = null, requested, bookingRequest, bookingChecklist = null, simulators, creditMemo = '' }: Props) {
  const showOfficerForm = role === 'LOAN_OFFICER' && status === 'REFERRED';
  const showApproverButtons = role === 'APPROVER' && status === 'PENDING_APPROVAL';
  const hasAction = canAct(role, status);

  return (
    <CaseCard title="Next action">
      <div className="space-y-4">
        {!hasAction && (
          <p className="text-sm text-muted-foreground">
            No action for your role at this stage. {nextActorText(status)}
          </p>
        )}
        {showOfficerForm && <OfficerActions applicationId={applicationId} grade={grade} score={score} requested={requested} creditMemo={creditMemo} />}
        {showApproverButtons && <ApproverButtons applicationId={applicationId} />}
        <BookingActions applicationId={applicationId} role={role} status={status} bookingRequest={bookingRequest} simulators={simulators} checklist={bookingChecklist} />
      </div>
    </CaseCard>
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

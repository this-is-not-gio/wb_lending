'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Vote } from 'lucide-react';
import { castVote } from '@/app/committee/actions';
import { CaseCard } from '@/components/case/case-card';
import { ProblemAlert, Textarea } from '@/components/legacy';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogLabel, DialogTitle } from '@/components/ui/dialog';
import { VOTE_LABEL } from '@/lib/committee';
import { refusalMessage } from '@/lib/review';
import type { CommitteeDetail, CommitteeVoteType } from '@/lib/types';
import { cn } from '@/lib/utils';

const PILL: Record<CommitteeVoteType, string> = {
  APPROVE: 'border-transparent bg-success-bg text-success',
  APPROVE_WITH_CONDITIONS: 'border-transparent bg-warning-bg text-warning',
  DECLINE: 'border-transparent bg-danger-bg text-danger',
};

interface Props {
  applicationId: string;
  committee: CommitteeDetail;
  /** The signed-in staff id: decides whether the vote actions show. Cosmetic; the API enforces membership. */
  meId: string;
  /** Case status; voting is only open while PENDING_COMMITTEE. */
  status: string;
}

/** Progress, each member's vote, and the vote actions for a member who has not voted yet. */
export function VotesCard({ applicationId, committee, meId, status }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'APPROVE_WITH_CONDITIONS' | 'DECLINE' | null>(null);
  const [text, setText] = useState('');

  const voted = committee.members.filter((m) => m.vote).length;
  const me = committee.members.find((m) => m.id === meId);
  const canVote = status === 'PENDING_COMMITTEE' && !committee.resolution && me && !me.vote;
  const pct = Math.min(100, Math.round((committee.approvals * 100) / committee.quorum));

  const submit = (vote: CommitteeVoteType, body: { conditions?: string; note?: string } = {}) =>
    start(async () => {
      setError(null);
      const res = await castVote(applicationId, { vote, ...body });
      if (res.ok) {
        setDialog(null);
        setText('');
        router.refresh();
      } else {
        setDialog(null);
        setError(refusalMessage(res.problem));
      }
    });

  const confirm = () => {
    if (dialog === 'APPROVE_WITH_CONDITIONS') submit(dialog, { conditions: text.trim() });
    else if (dialog === 'DECLINE') submit(dialog, { note: text.trim() });
  };

  return (
    <CaseCard title="Votes" tag={`Quorum ${committee.quorum}`}>
      <div className="space-y-4">
        <div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-secondary"
            role="progressbar"
            aria-label="Approvals toward quorum"
            aria-valuemin={0}
            aria-valuemax={committee.quorum}
            aria-valuenow={Math.min(committee.approvals, committee.quorum)}
          >
            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-sm text-muted-foreground" data-testid="vote-summary">
            {voted} of {committee.memberCount} voted · {committee.approvals} {committee.approvals === 1 ? 'approval' : 'approvals'} · quorum {committee.quorum}
          </p>
        </div>

        <ul className="divide-y divide-hairline text-sm">
          {committee.members.map((m) => (
            <li key={m.id} className="flex items-start justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="font-medium">{m.name}</p>
                {(m.conditions || m.note) && <p className="text-xs text-muted-foreground">“{m.conditions ?? m.note}”</p>}
                {m.votedAt && <p className="text-xs text-muted-foreground">{new Date(m.votedAt).toLocaleString('en-PH')}</p>}
              </div>
              {m.vote ? (
                <Badge variant="outline" className={cn('shrink-0 font-semibold', PILL[m.vote])}>{VOTE_LABEL[m.vote]}</Badge>
              ) : (
                <Badge variant="outline" className="shrink-0 border-transparent bg-secondary font-semibold text-secondary-foreground">Awaiting vote</Badge>
              )}
            </li>
          ))}
        </ul>

        {error && <ProblemAlert detail={error} />}

        {canVote && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={pending} onClick={() => { setText(''); setDialog('DECLINE'); }}>Decline</Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => { setText(''); setDialog('APPROVE_WITH_CONDITIONS'); }}>
              Approve with conditions
            </Button>
            <Button type="button" disabled={pending} onClick={() => submit('APPROVE')}>Approve</Button>
          </div>
        )}
      </div>

      <Dialog open={dialog !== null} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <DialogHeader icon={<Vote />}>
            <DialogTitle>{dialog === 'DECLINE' ? 'Decline' : 'Approve with conditions'}</DialogTitle>
            <DialogDescription>
              {dialog === 'DECLINE' ? 'Say why you are declining. This is recorded in the minutes.' : 'State the conditions. They are recorded in the minutes; they are not enforced at booking.'}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div>
              <DialogLabel htmlFor="vote-text">{dialog === 'DECLINE' ? 'Reason for declining' : 'Conditions'}</DialogLabel>
              <Textarea id="vote-text" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
            <Button type="button" disabled={pending || !text.trim()} onClick={confirm}>Submit vote</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </CaseCard>
  );
}

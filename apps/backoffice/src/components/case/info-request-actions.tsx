'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRightLeft, LogOut } from 'lucide-react';
import { completeInformationRequest, reassignApplication, withdrawApplication } from '@/app/actions';
import { ProblemAlert, Textarea } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogLabel, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { refusalMessage } from '@/lib/review';
import type { OfficerOption, OpenInformationRequest } from '@/lib/types';

const SENT_FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' };

/**
 * The "Information request sent" callout for an INFO_REQUESTED case, and below it "Borrower has complied".
 * Compliance is a staff-recorded simulation: there is no borrower channel, no note, and nothing is checked.
 */
export function InformationRequestSent({ applicationId, request }: { applicationId: string; request: OpenInformationRequest | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const complied = () =>
    start(async () => {
      setError(null);
      const res = await completeInformationRequest(applicationId);
      if (res.ok) router.refresh();
      else setError(refusalMessage(res.problem));
    });

  return (
    <div className="space-y-3">
      <div role="status" className="rounded-md border border-info/30 bg-info-bg p-4 text-sm text-info">
        <p className="font-semibold">Information request sent</p>
        {request ? (
          <>
            <p className="mt-1 text-xs">
              Sent {new Date(request.requestedAt).toLocaleString('en-PH', SENT_FORMAT)}
              {request.requestedBy.name ? ` by ${request.requestedBy.name}` : ''}
            </p>
            {request.items.length > 0 ? (
              <ul className="mt-2 list-disc pl-5" aria-label="Requested items">
                {request.items.map((i) => <li key={i.label}>{i.label}</li>)}
              </ul>
            ) : (
              <p className="mt-2">No specific items were listed.</p>
            )}
            {request.message && <p className="mt-2">“{request.message}”</p>}
            {request.borrowerRespondedAt && (
              <div className="mt-3 border-t border-info/30 pt-2" data-testid="borrower-response">
                <p className="font-semibold">Borrower responded</p>
                <p className="text-xs">{new Date(request.borrowerRespondedAt).toLocaleString('en-PH', SENT_FORMAT)}</p>
                {request.borrowerNote && <p className="mt-1">“{request.borrowerNote}”</p>}
              </div>
            )}
          </>
        ) : (
          <p className="mt-1">Waiting on the borrower.</p>
        )}
      </div>
      {error && <ProblemAlert detail={error} />}
      <div className="space-y-1">
        <Button type="button" className="w-full" disabled={pending} onClick={complied}>
          {pending ? 'Recording…' : 'Borrower has complied'}
        </Button>
        <p className="text-xs text-muted-foreground">Records the borrower’s response (simulated). Nothing is checked, and the case returns to review.</p>
      </div>
    </div>
  );
}

/** Footer row: who the case is assigned to (informational), then Reassign and Withdraw. */
export function CaseFooterActions({
  applicationId,
  assignedOfficer,
  officers,
}: {
  applicationId: string;
  assignedOfficer: { id: string; name: string | null } | null;
  officers: OfficerOption[];
}) {
  const [open, setOpen] = useState<'reassign' | 'withdraw' | null>(null);
  const close = (o: boolean) => { if (!o) setOpen(null); };
  return (
    <>
      <p className="text-xs text-muted-foreground">
        {assignedOfficer ? <>Assigned to <span className="font-semibold text-foreground">{assignedOfficer.name ?? 'an officer'}</span></> : 'Not assigned to an officer yet'}
      </p>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen('reassign')}>Reassign</Button>
        <Button type="button" variant="destructive" size="sm" onClick={() => setOpen('withdraw')}>Withdraw</Button>
      </div>
      <Dialog open={open === 'reassign'} onOpenChange={close}>
        <DialogContent>
          <ReassignForm applicationId={applicationId} assignedId={assignedOfficer?.id ?? null} officers={officers} onDone={() => setOpen(null)} />
        </DialogContent>
      </Dialog>
      <Dialog open={open === 'withdraw'} onOpenChange={close}>
        <DialogContent>
          <WithdrawForm applicationId={applicationId} onDone={() => setOpen(null)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function ReassignForm({ applicationId, assignedId, officers, onDone }: {
  applicationId: string;
  assignedId: string | null;
  officers: OfficerOption[];
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [officerId, setOfficerId] = useState('');
  const [error, setError] = useState<string | null>(null);
  // The API refuses the current assignee; leaving them out of the picker is a convenience.
  const choices = officers.filter((o) => o.id !== assignedId);
  const submit = () =>
    start(async () => {
      setError(null);
      const res = await reassignApplication(applicationId, officerId);
      if (res.ok) {
        onDone();
        router.refresh();
      } else setError(refusalMessage(res.problem));
    });
  return (
    <>
      <DialogHeader icon={<ArrowRightLeft />}>
        <DialogTitle>Reassign case</DialogTitle>
        <DialogDescription>Shows another loan officer as assigned. Any loan officer can still act on the case.</DialogDescription>
      </DialogHeader>
      <DialogBody>
        {error && <ProblemAlert detail={error} />}
        {choices.length === 0 ? (
          <p className="text-sm text-muted-foreground">There is no other loan officer to assign.</p>
        ) : (
          <div>
            <DialogLabel htmlFor="reassign-officer">Loan officer</DialogLabel>
            <Select value={officerId} onValueChange={setOfficerId}>
              <SelectTrigger id="reassign-officer" className="w-full"><SelectValue placeholder="Select a loan officer…" /></SelectTrigger>
              <SelectContent>
                {choices.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
        <Button type="button" disabled={!officerId || pending} onClick={submit}>{pending ? 'Reassigning…' : 'Reassign case'}</Button>
      </DialogFooter>
    </>
  );
}

/** Withdrawing ends the whole application. The note is optional. */
function WithdrawForm({ applicationId, onDone }: { applicationId: string; onDone: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = () =>
    start(async () => {
      setError(null);
      const res = await withdrawApplication(applicationId, { note: note.trim() || undefined });
      if (res.ok) {
        onDone();
        router.refresh();
      } else setError(refusalMessage(res.problem));
    });
  return (
    <>
      <DialogHeader icon={<LogOut />}>
        <DialogTitle>Withdraw application</DialogTitle>
        <DialogDescription>This ends the whole application. It cannot be reopened.</DialogDescription>
      </DialogHeader>
      <DialogBody>
        {error && <ProblemAlert detail={error} />}
        <div>
          <DialogLabel htmlFor="withdraw-note">Note (optional)</DialogLabel>
          <Textarea id="withdraw-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
        <Button type="button" variant="destructive" disabled={pending} onClick={submit}>{pending ? 'Withdrawing…' : 'Withdraw application'}</Button>
      </DialogFooter>
    </>
  );
}

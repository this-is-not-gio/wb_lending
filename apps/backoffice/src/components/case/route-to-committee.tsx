'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Users } from 'lucide-react';
import { routeToCommittee } from '@/app/committee/actions';
import { ProblemAlert, Textarea } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogLabel, DialogTitle } from '@/components/ui/dialog';
import { refusalMessage } from '@/lib/review';

/** Offered to an approver whose approval was refused with an authority breach. The API re-checks the breach and the note. */
export function RouteToCommittee({ applicationId }: { applicationId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      setError(null);
      const res = await routeToCommittee(applicationId, note.trim());
      if (res.ok) {
        setOpen(false);
        router.refresh();
      } else {
        setError(refusalMessage(res.problem));
      }
    });

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <Users /> Route to committee
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader icon={<Users />}>
            <DialogTitle>Route to credit committee</DialogTitle>
            <DialogDescription>This case is outside your authority. Committee members will vote; two approvals approve it.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {error && <ProblemAlert detail={error} />}
            <div>
              <DialogLabel htmlFor="route-note">Note for the committee</DialogLabel>
              <Textarea id="route-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="button" disabled={pending || !note.trim()} onClick={submit}>Route to committee</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

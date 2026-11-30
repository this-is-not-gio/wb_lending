'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { recordManualClearance, rescreenCase } from '@/app/actions';
import { ProblemAlert, Textarea } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogLabel, DialogTitle } from '@/components/ui/dialog';
import { refusalMessage } from '@/lib/review';
import type { HoldView } from '@/lib/screening-hold';
import { cn } from '@/lib/utils';

const TONE = {
  ok: { box: 'border-success/30 bg-success-bg text-success', Icon: CheckCircle2 },
  warn: { box: 'border-warning/30 bg-warning-bg text-warning', Icon: AlertTriangle },
  danger: { box: 'border-danger/30 bg-danger-bg text-danger', Icon: XCircle },
} as const;

/** AML screening hold on the case page, with the reviewer's choices. The API enforces every rule. */
export function ScreeningHoldCard({ applicationId, hold }: { applicationId: string; hold: HoldView }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [note, setNote] = useState('');
  const { box, Icon } = TONE[hold.tone];

  const run = (fn: () => Promise<{ ok: true } | { ok: false; problem: Parameters<typeof refusalMessage>[0] }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res.ok) {
        setClearing(false);
        setNote('');
        router.refresh();
      } else {
        setError(refusalMessage(res.problem));
      }
    });

  return (
    <div role="status" data-testid="screening-hold" data-tone={hold.tone} className={cn('space-y-3 rounded-xl border px-4 py-3 text-sm', box)}>
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 size-5 shrink-0" />
        <p>
          <strong className="font-semibold">{hold.headline}.</strong> {hold.detail}
        </p>
      </div>
      {error && <ProblemAlert detail={error} />}
      {(hold.canRescreen || hold.canClear) && (
        <div className="flex flex-wrap justify-end gap-2">
          {hold.canRescreen && (
            <Button type="button" variant="outline" disabled={pending} onClick={() => run(() => rescreenCase(applicationId))}>
              <RefreshCw /> {pending && !clearing ? 'Screening…' : 'Re-run screening'}
            </Button>
          )}
          {hold.canClear && (
            <Button type="button" variant="outline" disabled={pending} onClick={() => setClearing(true)}>
              <ShieldCheck /> Record manual clearance
            </Button>
          )}
        </div>
      )}
      <Dialog open={clearing} onOpenChange={setClearing}>
        <DialogContent>
          <DialogHeader icon={<ShieldCheck />}>
            <DialogTitle>Record a manual AML clearance</DialogTitle>
            <DialogDescription>
              Use this only after checking the applicant against the sanctions and watchlists by hand. Your name and note are recorded,
              and another approver must approve the case.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {error && <ProblemAlert detail={error} />}
            <div>
              <DialogLabel htmlFor="clearance-note">What you checked (10–500 characters)</DialogLabel>
              <Textarea id="clearance-note" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setClearing(false)}>Cancel</Button>
            <Button type="button" disabled={pending || note.trim().length < 10} onClick={() => run(() => recordManualClearance(applicationId, note.trim()))}>
              Record clearance
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

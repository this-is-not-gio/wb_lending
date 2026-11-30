'use client';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { approveWriteOff, rejectWriteOff } from '@/app/actions';
import { Input, Label } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCentavos } from '@/lib/money';
import type { ProblemDetails, WriteOffView } from '@/lib/types';
import { RowProblem, WriteOffPanel } from './write-off-panel';

/**
 * Approver's write-off recommendations: Approve, or Reject with a reason. Showing the buttons is cosmetic; the API
 * enforces maker-checker, authority and status, and a refusal (with the committee hint) is shown on its row.
 */
export function WriteOffApprovals({ requests }: { requests: WriteOffView[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [problems, setProblems] = useState<Record<string, ProblemDetails>>({});
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const run = (id: string, call: () => Promise<{ ok: true } | { ok: false; problem: ProblemDetails }>) =>
    start(async () => {
      setProblems((p) => {
        const { [id]: _gone, ...rest } = p;
        return rest;
      });
      const res = await call();
      if (res.ok) {
        setRejecting(null);
        setReason('');
      } else setProblems((p) => ({ ...p, [id]: res.problem }));
      router.refresh();
    });

  if (requests.length === 0) {
    return (
      <div className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
        <p className="font-semibold">Nothing to approve</p>
        <p className="mt-1 text-sm text-muted-foreground">Write-off recommendations appear here.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="write-off-approvals">
      {requests.map((w) => (
        <Card key={w.id} data-testid="write-off-row">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-baseline gap-x-3">
              <Link href={`/collections/${w.loanAccountId}`} className="hover:underline">{w.borrowerName}</Link>
              <span className="font-mono text-xs font-normal text-muted-foreground">{w.accountNumber}</span>
              <span className="text-sm font-normal text-muted-foreground">Amount {formatCentavos(w.amountCentavos)}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <WriteOffPanel writeOff={w} />
            {problems[w.id] && <RowProblem problem={problems[w.id]} />}
            {rejecting === w.id && (
              <div>
                <Label htmlFor={`reject-${w.id}`}>Reason for rejecting</Label>
                <Input id={`reject-${w.id}`} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
              </div>
            )}
            {w.status === 'RECOMMENDED' && (
              <div className="flex flex-wrap justify-end gap-2">
                {rejecting !== w.id ? (
                  <>
                    <Button type="button" variant="outline" disabled={pending} onClick={() => { setRejecting(w.id); setReason(''); }}>Reject</Button>
                    <Button type="button" disabled={pending} onClick={() => run(w.id, () => approveWriteOff(w.id))}>
                      {pending ? 'Approving…' : 'Approve'}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button type="button" variant="outline" disabled={pending} onClick={() => setRejecting(null)}>Cancel</Button>
                    <Button type="button" variant="destructive" disabled={pending} onClick={() => run(w.id, () => rejectWriteOff(w.id, reason.trim()))}>
                      Confirm reject
                    </Button>
                  </>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

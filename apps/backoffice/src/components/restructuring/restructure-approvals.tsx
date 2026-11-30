'use client';
import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { approveRestructure, rejectRestructure, retryRestructureBooking } from '@/app/actions';
import { Input, Label } from '@/components/legacy';
import { RestructurePanel } from '@/components/collections/restructure-panel';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { IdempotencyKeys, isTransportFailure } from '@/lib/booking';
import { formatCentavos } from '@/lib/money';
import type { ProblemDetails, RestructureView } from '@/lib/types';

/** An API refusal shown on its row: the detail and, when there is one, the hint (for example the credit-committee route). */
function RowProblem({ problem }: { problem: ProblemDetails }) {
  return (
    <div role="alert" className="rounded-md border border-danger/30 bg-danger-bg p-3 text-sm text-danger">
      <p className="font-semibold">{problem.title ?? 'Request failed'}</p>
      {problem.detail && <p className="mt-1">{problem.detail}</p>}
      {problem.hint && <p className="mt-1 font-semibold">{problem.hint}</p>}
    </div>
  );
}

/**
 * Approver's restructure requests: Approve, Reject (with a reason) and, for an APPROVED request that core banking could
 * not book, Retry booking. Hiding or showing a button is cosmetic; the API enforces maker-checker, authority and status.
 * Each click takes its own Idempotency-Key (kept only if the call never reached the API); Retry booking is always a new
 * click, so it never replays a stored 503.
 */
export function RestructureApprovals({ requests }: { requests: RestructureView[] }) {
  const router = useRouter();
  const keys = useRef(new IdempotencyKeys()).current;
  const [pending, start] = useTransition();
  const [problems, setProblems] = useState<Record<string, ProblemDetails>>({});
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const run = (id: string, action: string, call: () => Promise<{ ok: true } | { ok: false; problem: ProblemDetails }>) =>
    start(async () => {
      setProblems((p) => {
        const { [id]: _gone, ...rest } = p;
        return rest;
      });
      const res = await call();
      if (res.ok || !isTransportFailure(res.problem)) keys.settle(action);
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
        <p className="mt-1 text-sm text-muted-foreground">Proposed restructures appear here.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="restructure-approvals">
      {requests.map((r) => (
        <Card key={r.id} data-testid="restructure-row">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-baseline gap-x-3">
              <Link href={`/collections/${r.loanAccountId}`} className="hover:underline">{r.borrowerName}</Link>
              <span className="font-mono text-xs font-normal text-muted-foreground">{r.accountNumber}</span>
              {r.outstandingPrincipalCentavos !== null && (
                <span className="text-sm font-normal text-muted-foreground">Outstanding {formatCentavos(r.outstandingPrincipalCentavos)}</span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <RestructurePanel restructure={r} />
            {problems[r.id] && <RowProblem problem={problems[r.id]} />}
            {rejecting === r.id && (
              <div>
                <Label htmlFor={`reject-${r.id}`}>Reason for rejecting</Label>
                <Input id={`reject-${r.id}`} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {r.status === 'PROPOSED' && rejecting !== r.id && (
                <>
                  <Button type="button" variant="outline" disabled={pending} onClick={() => { setRejecting(r.id); setReason(''); }}>Reject</Button>
                  <Button type="button" disabled={pending} onClick={() => run(r.id, `approve:${r.id}`, () => approveRestructure(r.id, keys.keyFor(`approve:${r.id}`)))}>
                    {pending ? 'Approving…' : 'Approve'}
                  </Button>
                </>
              )}
              {r.status === 'PROPOSED' && rejecting === r.id && (
                <>
                  <Button type="button" variant="outline" disabled={pending} onClick={() => setRejecting(null)}>Cancel</Button>
                  <Button type="button" variant="destructive" disabled={pending} onClick={() => run(r.id, `reject:${r.id}`, () => rejectRestructure(r.id, reason.trim()))}>
                    Confirm reject
                  </Button>
                </>
              )}
              {r.status === 'APPROVED' && (
                // Retry is a new click: it always takes a fresh key, so the stored 503 of the failed attempt is not replayed.
                <Button type="button" disabled={pending} onClick={() => run(r.id, `book:${r.id}`, () => retryRestructureBooking(r.id, keys.renew(`book:${r.id}`)))}>
                  {pending ? 'Retrying…' : 'Retry booking'}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

import { Badge } from '@/components/ui/badge';
import { formatCentavos } from '@/lib/money';
import { WRITE_OFF_STATUS_LABEL, writeOffBadgeVariant } from '@/lib/write-off';
import type { ProblemDetails, WriteOffView } from '@/lib/types';

/** An API refusal shown on its row: the detail and, when there is one, the hint (for example the credit-committee route). */
export function RowProblem({ problem }: { problem: ProblemDetails }) {
  return (
    <div role="alert" className="rounded-md border border-danger/30 bg-danger-bg p-3 text-sm text-danger">
      <p className="font-semibold">{problem.title ?? 'Request failed'}</p>
      {problem.detail && <p className="mt-1">{problem.detail}</p>}
      {problem.hint && <p className="mt-1 font-semibold">{problem.hint}</p>}
    </div>
  );
}

/** A write-off request: status, amount, who recommended/decided it, and recovered and remaining amounts. */
export function WriteOffPanel({ writeOff: w }: { writeOff: WriteOffView | null }) {
  if (!w) return <p className="text-sm text-muted-foreground">No write-off recommendation.</p>;
  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={writeOffBadgeVariant(w.status)}>{WRITE_OFF_STATUS_LABEL[w.status]}</Badge>
        <span className="font-mono tabular-nums">{formatCentavos(w.amountCentavos)}</span>
        <span className="text-muted-foreground">recommended by {w.recommendedByName ?? '—'}</span>
      </div>
      <p>Reason: {w.reason}</p>
      {w.approvedByName && <p className="text-muted-foreground">Approved by {w.approvedByName}</p>}
      {w.rejectedByName && <p className="text-muted-foreground">Rejected by {w.rejectedByName}: {w.rejectedReason}</p>}
      {w.status === 'WRITTEN_OFF' && (
        <p>
          Recovered <span className="font-mono tabular-nums">{formatCentavos(w.recoveredCentavos)}</span> · Remaining{' '}
          <span className="font-mono tabular-nums">{formatCentavos(w.remainingCentavos)}</span>
        </p>
      )}
    </div>
  );
}

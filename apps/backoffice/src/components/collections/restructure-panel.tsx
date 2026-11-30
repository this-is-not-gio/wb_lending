import { Badge } from '@/components/ui/badge';
import { formatCentavos } from '@/lib/money';
import { RESTRUCTURE_STATUS_LABEL } from '@/lib/restructure';
import type { RestructureStatus, RestructureView } from '@/lib/types';

const MANILA = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export const restructureBadgeVariant = (s: RestructureStatus) =>
  s === 'REJECTED' ? 'destructive' : s === 'BOOKED' ? 'secondary' : 'outline';

/** The loan's latest restructure request with its stored preview schedule (LND-CLX-005). */
export function RestructurePanel({ restructure }: { restructure: RestructureView | null }) {
  if (!restructure) return <p className="text-sm text-muted-foreground">No restructure request.</p>;
  const r = restructure;
  return (
    <div className="space-y-3 text-sm" data-testid="restructure">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Badge variant={restructureBadgeVariant(r.status)}>{RESTRUCTURE_STATUS_LABEL[r.status]}</Badge>
        <span className="text-muted-foreground">{r.source === 'BORROWER' ? 'Borrower request' : 'Collector request'} · {MANILA.format(new Date(r.createdAt))}</span>
      </div>
      <p>{r.reason}</p>
      {r.tenorMonths !== null && (
        <p className="text-muted-foreground">
          {r.tenorMonths} months{r.holiday ? ' with a one-month holiday' : ''}
          {r.proposedByName ? ` · proposed by ${r.proposedByName}` : ''}
          {r.approvedByName ? ` · approved by ${r.approvedByName}` : ''}
        </p>
      )}
      {r.status === 'APPROVED' && <p className="font-semibold text-warning" role="status">Approved, not yet booked in core banking.</p>}
      {r.status === 'REJECTED' && <p className="font-semibold text-danger">Rejected: {r.rejectedReason}</p>}
      {r.preview && r.preview.length > 0 && (
        <table className="min-w-full" data-testid="restructure-preview">
          <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="py-1 pr-4 font-semibold">#</th>
              <th className="py-1 pr-4 font-semibold">Due</th>
              <th className="py-1 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {r.preview.map((i) => (
              <tr key={i.number}>
                <td className="py-1 pr-4 font-mono tabular-nums">{i.number}</td>
                <td className="py-1 pr-4">{i.dueDate}</td>
                <td className="py-1 text-right font-mono tabular-nums">{formatCentavos(i.totalCentavos)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td className="py-1 pr-4" colSpan={2}>Total (no interest or fees)</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatCentavos(r.preview.reduce((s, i) => s + i.totalCentavos, 0))}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  );
}

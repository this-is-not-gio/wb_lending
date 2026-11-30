import { Badge } from '@/components/ui/badge';
import { PROMISE_STATUS_LABEL } from '@/lib/collections';
import { formatCentavos } from '@/lib/money';
import type { PromiseView } from '@/lib/types';

const MANILA = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** The loan's promises to pay, newest first, with their derived status (LND-CLX-004). */
export function PromisePanel({ promises }: { promises: PromiseView[] }) {
  if (promises.length === 0) return <p className="text-sm text-muted-foreground">No promises yet.</p>;
  return (
    <ul className="divide-y" data-testid="promises">
      {promises.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
          <span className="font-semibold">{formatCentavos(p.amountCentavos)} by {p.payBy}</span>
          <Badge variant={p.status === 'BROKEN' ? 'destructive' : p.status === 'KEPT' ? 'secondary' : 'outline'}>{PROMISE_STATUS_LABEL[p.status]}</Badge>
          <span className="text-muted-foreground">
            {MANILA.format(new Date(p.recordedAt))}{p.recordedByName ? ` · ${p.recordedByName}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

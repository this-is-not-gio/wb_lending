import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import type { AmlEscalationRow } from '@/lib/types';
import { EscalationRow } from './escalation-row';

const COLUMNS = ['Applicant', 'Amount', 'Screening', 'Reason', 'Escalated'];

/** Read-only list in the same table design as the work queue. */
export function EscalationsTable({ rows }: { rows: AmlEscalationRow[] }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
        <p className="font-semibold">No AML escalations</p>
        <p className="mt-1 text-sm text-muted-foreground">Sanctions declines are listed here as soon as they are decided.</p>
      </div>
    );
  }
  return (
    <ScrollArea className="rounded-lg border bg-card shadow-sm">
      <table className="min-w-full text-sm">
        <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            {COLUMNS.map((h) => (
              <th key={h} className={`px-4 py-3 font-semibold ${h === 'Amount' ? 'text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <EscalationRow key={r.id} row={r} />
          ))}
        </tbody>
      </table>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  );
}

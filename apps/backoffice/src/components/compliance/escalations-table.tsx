import Link from 'next/link';
import { Mono } from '@/components/typography';
import { formatCentavos } from '@/lib/money';
import { screeningText } from '@/lib/screening';
import type { AmlEscalationRow } from '@/lib/types';

const whenFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' };

/** Read-only list: each row links to the case; there are no actions. */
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
    <div className="overflow-x-auto rounded-lg border bg-card shadow-sm">
      <table className="min-w-full text-sm">
        <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            {['Applicant', 'Amount', 'Screening', 'Reasons', 'Escalated'].map((h) => (
              <th key={h} className={`px-4 py-3 font-semibold${h === 'Amount' ? ' text-right' : ''}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.id} className="hover:bg-muted/40">
              <td className="px-4 py-3">
                <Link href={`/cases/${r.applicationId}`} className="font-medium hover:underline">{r.applicantName}</Link>
                <div className="text-xs text-muted-foreground"><Mono>{r.reference}</Mono></div>
              </td>
              <td className="px-4 py-3 text-right tabular-nums">{formatCentavos(r.amountCentavos)}</td>
              <td className="px-4 py-3">{screeningText(r.screening)}</td>
              <td className="px-4 py-3"><Mono>{r.reasonCodes.join(', ')}</Mono></td>
              <td className="px-4 py-3 text-muted-foreground">{new Date(r.escalatedAt).toLocaleString('en-PH', whenFormat)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

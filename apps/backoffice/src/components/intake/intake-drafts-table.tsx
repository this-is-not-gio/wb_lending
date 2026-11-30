import { DraftRow } from './draft-row';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import type { DraftSummary } from '@/lib/types';

export const EMPTY_DRAFTS = 'No drafts yet. Upload a spreadsheet or email bundle to start.';

const COLUMNS = ['Applicant', 'Product', 'Amount', 'Source', 'Extraction', 'Action'];

/** The officer's drafts, laid out like the work queue: what each came from and what is still missing. */
export function IntakeDraftsTable({ drafts }: { drafts: DraftSummary[] }) {
  if (drafts.length === 0) {
    return (
      <div className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
        <p className="font-semibold">No drafts</p>
        <p className="mt-1 text-sm text-muted-foreground">{EMPTY_DRAFTS}</p>
      </div>
    );
  }
  return <DraftsTable drafts={drafts} />;
}

/** The queue-styled table of drafts; shared by the intake screen and the work queue. */
export function DraftsTable({ drafts, actionLabel }: { drafts: DraftSummary[]; actionLabel?: string }) {
  return (
    <ScrollArea className="rounded-lg border bg-card shadow-sm">
      <table className="min-w-full text-sm">
        <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            {COLUMNS.map((h) => (
              <th key={h} className={`px-4 py-3 font-semibold ${h === 'Amount' || h === 'Action' ? 'text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {drafts.map((d) => (
            <DraftRow key={d.id} draft={d} actionLabel={actionLabel} />
          ))}
        </tbody>
      </table>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  );
}

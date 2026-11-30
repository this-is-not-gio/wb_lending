import { Info } from 'lucide-react';
import type { IntakeBatch } from '@/lib/types';

/** "<file> · 4 imported · 1 needs attention · 1 not imported". Pure, for the banner and its tests. */
export function batchSummary(b: IntakeBatch): string {
  const name = b.kind === 'SPREADSHEET' ? (b.fileName ?? 'Spreadsheet') : `Email from ${b.sender ?? 'unknown sender'}`;
  return [name, `${b.imported} imported`, `${b.needsAttention} needs attention`, `${b.notImported} not imported`].join(' · ');
}

/** Result of the officer's latest upload, with the rows that were not imported and why. */
export function BatchBanner({ batch }: { batch: IntakeBatch | null }) {
  if (!batch) return null;
  return (
    <div role="status" aria-label="Latest intake" className="flex items-start gap-2 rounded-md border border-primary/20 bg-secondary p-3 text-sm">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">
        <p className="font-medium">{batchSummary(batch)}</p>
        {batch.kind === 'EMAIL' && batch.subject && <p className="text-xs text-muted-foreground">Subject: {batch.subject}</p>}
        {batch.rejected.length > 0 && (
          <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground" aria-label="Rows not imported">
            {batch.rejected.map((r) => (
              <li key={r.row}>
                Row {r.row}: {r.reason}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

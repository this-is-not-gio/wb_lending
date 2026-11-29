import { CaseCard } from '@/components/case/case-card';
import { formatSize } from '@/app/cases/new/required-documents';
import type { DocumentView } from '@/lib/types';

const whenFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' };

export function DocumentsCard({ documents }: { documents: DocumentView[] }) {
  return (
    <CaseCard title="Documents">
      {documents.length === 0 ? (
        <p className="text-sm text-muted-foreground">No documents were captured for this case.</p>
      ) : (
        <ul className="divide-y divide-border">
          {documents.map((d) => (
            <li key={d.id} data-testid="case-document" className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="text-sm font-medium">{d.label}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {d.fileName} · {formatSize(d.sizeBytes)} · {new Date(d.uploadedAt).toLocaleString('en-PH', whenFormat)}
                </p>
              </div>
              <a href={`/api/documents/${d.id}`} className="shrink-0 text-sm font-medium text-primary hover:underline">
                Download
              </a>
            </li>
          ))}
        </ul>
      )}
    </CaseCard>
  );
}

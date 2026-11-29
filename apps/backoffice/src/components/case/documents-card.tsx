import { Check, Clock } from 'lucide-react';
import { CaseCard } from '@/components/case/case-card';
import { formatSize } from '@/lib/format-size';
import type { DocumentView, InformationRequestSummary, RequiredDocument } from '@/lib/types';

const whenFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' };

interface Props {
  documents: DocumentView[];
  /** The product's suggested documents; any not on file are listed as missing. Never a requirement. */
  suggested?: RequiredDocument[];
  /** Every information request sent on the case. A completed one shows its items as received. */
  requests?: InformationRequestSummary[];
}

export function DocumentsCard({ documents, suggested = [], requests = [] }: Props) {
  const missing = suggested.filter((s) => !documents.some((d) => d.type === s.type));
  const asked = requests.filter((r) => r.status !== 'WITHDRAWN' && r.items.length > 0);
  const empty = documents.length === 0 && missing.length === 0 && asked.length === 0;
  return (
    <CaseCard title="Documents">
      {empty ? (
        <p className="text-sm text-muted-foreground">No documents were captured for this case.</p>
      ) : (
        <div className="space-y-4">
          {documents.length > 0 && (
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
          {missing.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Not on file</p>
              <ul className="divide-y divide-border">
                {missing.map((m) => (
                  <li key={m.type} data-testid="missing-document" className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <p className="text-sm">{m.label}</p>
                    <span className="shrink-0 text-xs text-muted-foreground">Missing</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {asked.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Requested from the borrower</p>
              <ul className="divide-y divide-border">
                {asked.flatMap((r) =>
                  r.items.map((item, i) => (
                    <li key={`${r.id}-${i}`} data-testid="requested-item" className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                      <p className="text-sm">{item.label}</p>
                      {r.status === 'COMPLIED' ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-success">
                          <Check className="size-3.5" aria-hidden /> Received
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                          <Clock className="size-3.5" aria-hidden /> Pending
                        </span>
                      )}
                    </li>
                  )),
                )}
              </ul>
            </div>
          )}
        </div>
      )}
    </CaseCard>
  );
}

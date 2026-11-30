import { Check, Circle, Download, Eye, X } from 'lucide-react';
import { CaseCard } from '@/components/case/case-card';
import { Button } from '@/components/ui/button';
import { formatSize } from '@/lib/format-size';
import type { DocumentView, InformationRequestSummary, RequiredDocument } from '@/lib/types';

const whenFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' };

type DocState = 'received' | 'requested' | 'missing';

const STATE_STYLE: Record<DocState, { box: string; Icon: typeof Check; label: string }> = {
  received: { box: 'bg-success-bg text-success', Icon: Check, label: 'On file' },
  missing: { box: 'bg-danger-bg text-danger', Icon: X, label: 'Missing' },
  requested: { box: 'bg-muted text-muted-foreground', Icon: Circle, label: 'Requested' },
};

/** The small card beside each document: a check when on file, a cross when missing, a circle while requested. */
function StateIcon({ state }: { state: DocState }) {
  const { box, Icon, label } = STATE_STYLE[state];
  return (
    <div className={`grid size-6 shrink-0 place-items-center rounded ${box}`} role="img" aria-label={label} data-icon={state}>
      <Icon className="size-3.5" aria-hidden />
    </div>
  );
}

/** View (new tab) and Download for one uploaded file. */
function FileActions({ doc: d }: { doc: DocumentView }) {
  return (
    <div className="flex shrink-0 gap-2">
      <Button asChild variant="outline" size="sm">
        <a href={`/api/documents/${d.id}`} target="_blank" rel="noopener noreferrer" aria-label={`View ${d.label}`}>
          <Eye /> View
        </a>
      </Button>
      <Button asChild variant="outline" size="sm">
        <a href={`/api/documents/${d.id}`} download={d.fileName} aria-label={`Download ${d.label}`}>
          <Download /> Download
        </a>
      </Button>
    </div>
  );
}

/** Uploaded files, one row each with View and Download. A type can hold several files. */
function DocumentList({ docs }: { docs: DocumentView[] }) {
  return (
    <ul className="divide-y divide-border">
      {docs.map((d) => (
        <li key={d.id} data-testid="case-document" className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
          <StateIcon state="received" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{d.label}</p>
            <p className="truncate text-xs text-muted-foreground">
              {d.fileName} · {formatSize(d.sizeBytes)} · {new Date(d.uploadedAt).toLocaleString('en-PH', whenFormat)}
            </p>
          </div>
          <FileActions doc={d} />
        </li>
      ))}
    </ul>
  );
}

interface Props {
  documents: DocumentView[];
  /** The product's suggested documents; any not on file are listed as missing. Never a requirement. */
  suggested?: RequiredDocument[];
  /** Every information request sent on the case. A completed one shows its items as received. */
  requests?: InformationRequestSummary[];
}

export function DocumentsCard({ documents, suggested = [], requests = [] }: Props) {
  const missing = suggested.filter((s) => !documents.some((d) => d.type === s.type));
  const missingLabels = new Set(missing.map((m) => m.label));
  const live = requests.filter((r) => r.status !== 'WITHDRAWN');
  /** The request form offers the needed documents by label, so a request item matches its row by label. A missing row changes state when the borrower was asked for it: Requested while open, Received once marked complied. */
  const stateOf = (label: string): DocState => {
    const hits = live.filter((r) => r.items.some((i) => i.label === label));
    // A complied request that named none of the missing documents (message only, "Other document") covers them all.
    const generic = live.some((r) => r.status === 'COMPLIED' && !r.items.some((i) => missingLabels.has(i.label)));
    if (generic || hits.some((r) => r.status === 'COMPLIED')) return 'received';
    return hits.length > 0 ? 'requested' : 'missing';
  };
  // Items already shown on a missing row are not listed a second time below.
  const asked = live
    .map((r) => ({ ...r, items: r.items.filter((i) => !missingLabels.has(i.label)) }))
    .filter((r) => r.items.length > 0);
  // Files whose type is not one of the product's suggested documents sit together as "Other documents".
  const suggestedTypes = new Set(suggested.map((x) => x.type));
  const onFile = documents.filter((d) => suggestedTypes.has(d.type));
  const others = documents.filter((d) => !suggestedTypes.has(d.type));
  /** Once a requested document is received, its uploaded file (matched by label) can be viewed or downloaded. */
  const filesFor = (label: string) => documents.filter((d) => d.label === label);
  const empty = documents.length === 0 && missing.length === 0 && asked.length === 0;
  return (
    <CaseCard title="Documents">
      {empty ? (
        <p className="text-sm text-muted-foreground">No documents were captured for this case.</p>
      ) : (
        <div className="space-y-4">
          {onFile.length > 0 && <DocumentList docs={onFile} />}
          {others.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Other documents ({others.length})</p>
              <DocumentList docs={others} />
            </div>
          )}
          {missing.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Not on file</p>
              <ul className="divide-y divide-border">
                {missing.map((m) => {
                  const state = stateOf(m.label);
                  return (
                    <li key={m.type} data-testid="missing-document" data-state={state} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                      <StateIcon state={state} />
                      <p className="flex-1 text-sm">{m.label}</p>
                      {state === 'received' && filesFor(m.label).map((f) => <FileActions key={f.id} doc={f} />)}
                      <span className={`shrink-0 text-xs ${state === 'received' ? 'font-medium text-success' : 'text-muted-foreground'}`}>
                        {state === 'received' ? 'Received' : state === 'requested' ? 'Requested' : 'Missing'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {asked.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Requested from the borrower</p>
              <ul className="divide-y divide-border">
                {asked.flatMap((r) =>
                  r.items.map((item, i) => (
                    <li key={`${r.id}-${i}`} data-testid="requested-item" className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                      <StateIcon state={r.status === 'COMPLIED' ? 'received' : 'requested'} />
                      <p className="flex-1 text-sm">{item.label}</p>
                      {r.status === 'COMPLIED' && filesFor(item.label).map((f) => <FileActions key={f.id} doc={f} />)}
                      <span className={`shrink-0 text-xs ${r.status === 'COMPLIED' ? 'font-medium text-success' : 'text-muted-foreground'}`}>
                        {r.status === 'COMPLIED' ? 'Received' : 'Pending'}
                      </span>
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

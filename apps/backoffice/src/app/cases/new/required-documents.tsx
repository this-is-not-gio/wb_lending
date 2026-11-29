'use client';
import { useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import { uploadDocument } from '../../actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { ProblemDetails, RequiredDocument, UploadedDocument } from '@/lib/types';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ACCEPT = 'application/pdf,image/jpeg,image/png';
const ACCEPTED_TYPES = ACCEPT.split(',');

/** Uploaded documents keyed by required-document type. */
export type Uploads = Record<string, UploadedDocument | undefined>;

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** UX hint only; the API decides from the file's bytes. */
export function clientFileError(file: { type: string; size: number }): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) return 'Only PDF, JPG or PNG files are accepted.';
  if (file.size > MAX_UPLOAD_BYTES) return 'The file is larger than the 10 MB limit.';
  return null;
}

function problemText(p: ProblemDetails): string {
  return p.detail ?? p.title ?? 'Upload failed.';
}

function DocumentRow({
  doc,
  uploaded,
  onUploaded,
  onRemoved,
}: {
  doc: RequiredDocument;
  uploaded?: UploadedDocument;
  onUploaded: (d: UploadedDocument) => void;
  onRemoved: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const hint = clientFileError(file);
    if (hint) {
      setError(hint);
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set('type', doc.type);
      fd.set('file', file);
      const res = await uploadDocument(fd);
      if (res.ok) onUploaded(res.document);
      else setError(problemText(res.problem));
    } catch {
      setError('The upload failed. Try again.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0" data-testid={`doc-row-${doc.type}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">{doc.label}</p>
          <p className="truncate text-xs text-muted-foreground">
            {busy ? 'Uploading…' : uploaded ? `${uploaded.fileName} · ${formatSize(uploaded.sizeBytes)}` : 'Not uploaded'}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
            {uploaded ? 'Replace' : 'Upload'}
          </Button>
          {uploaded && !busy && (
            <Button type="button" variant="ghost" size="sm" onClick={onRemoved}>
              Remove
            </Button>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="hidden"
        aria-label={`${doc.label} file`}
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </li>
  );
}

export function RequiredDocuments({
  required,
  uploads,
  onChange,
}: {
  required: RequiredDocument[] | null;
  uploads: Uploads;
  onChange: (uploads: Uploads) => void;
}) {
  return (
    <Card>
      <CardHeader className="gap-0 border-b">
        <CardTitle className="text-sm font-semibold">Required documents</CardTitle>
      </CardHeader>
      <CardContent>
        {required === null ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center" data-testid="documents-empty">
            <span aria-hidden className="grid size-[42px] place-items-center rounded-[12px] border border-hairline bg-secondary text-foreground">
              <FileText className="size-5" strokeWidth={1.8} />
            </span>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold">Pick a loan product first</h3>
              <p className="max-w-xs text-xs text-muted-foreground">The documents it needs will show up here.</p>
            </div>
          </div>
        ) : required.length === 0 ? (
          <p className="text-sm text-muted-foreground">This product needs no documents.</p>
        ) : (
          <ul className="divide-y">
            {required.map((doc) => (
              <DocumentRow
                key={doc.type}
                doc={doc}
                uploaded={uploads[doc.type]}
                onUploaded={(d) => onChange({ ...uploads, [doc.type]: d })}
                onRemoved={() => onChange({ ...uploads, [doc.type]: undefined })}
              />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

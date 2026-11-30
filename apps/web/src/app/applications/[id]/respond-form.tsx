'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { respondToRequest, uploadDocument } from '../../actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ProblemAlert } from '@/components/problem-alert';
import type { OpenRequest, ProblemDetails } from '@/lib/types';

const FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' };

/** The open information request: its items and message, and a form to upload documents and send a response. */
export function RequestResponseForm({ applicationId, request }: { applicationId: string; request: OpenRequest }) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState('');
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    setPending(true);
    try {
      const documentIds: string[] = [];
      for (const file of files) {
        const form = new FormData();
        form.set('type', 'PAYSLIP');
        form.set('file', file);
        const up = await uploadDocument(form);
        if (!up.ok) {
          setProblem(up.problem);
          setPending(false);
          return;
        }
        documentIds.push(up.document.id);
      }
      const res = await respondToRequest(applicationId, { documentIds, note: note.trim() });
      if (!res.ok) {
        setProblem(res.problem);
        setPending(false);
        return;
      }
      setPending(false);
      setFiles([]);
      setNote('');
      router.refresh();
    } catch {
      setProblem({ status: 0, title: "We couldn't reach the server", detail: 'Give it a moment and try again.' });
      setPending(false);
    }
  }

  return (
    <div className="space-y-4" data-testid="info-request">
      <div role="status" className="rounded-md border border-info/30 bg-info-bg p-4 text-sm text-info">
        <p className="font-semibold">We need a little more from you</p>
        {request.items.length > 0 && (
          <ul className="mt-2 list-disc pl-5" aria-label="Requested items">
            {request.items.map((i) => (
              <li key={i.label}>{i.label}</li>
            ))}
          </ul>
        )}
        {request.message && <p className="mt-2">“{request.message}”</p>}
        {request.respondedAt && (
          <p className="mt-2 text-xs" data-testid="responded">
            You responded on {new Date(request.respondedAt).toLocaleString('en-PH', FORMAT)}. You can send more below.
          </p>
        )}
      </div>
      <form onSubmit={submit} className="space-y-3" aria-busy={pending}>
        {problem && <ProblemAlert problem={problem} />}
        <label className="block space-y-1.5 text-sm font-medium">
          Upload documents
          <Input
            type="file"
            multiple
            accept="application/pdf,image/jpeg,image/png"
            disabled={pending}
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          />
        </label>
        <label className="block space-y-1.5 text-sm font-medium">
          Note (optional)
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={2000}
            rows={3}
            disabled={pending}
            className="w-full rounded-md border border-input bg-white px-3 py-2 text-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          />
        </label>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {pending ? 'Sending…' : 'Send response'}
        </Button>
      </form>
    </div>
  );
}

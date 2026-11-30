'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileSpreadsheet } from 'lucide-react';
import { uploadSpreadsheet } from '@/app/intake/actions';
import { ProblemAlert } from '@/components/legacy';
import { Button } from '@/components/ui/button';

/** "Upload partner spreadsheet": picks a CSV and posts it to the server action, then refreshes the screen. */
export function UploadSpreadsheet() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ detail?: string; errors?: string[] } | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set('file', file);
      const res = await uploadSpreadsheet(fd);
      if (res.ok) router.refresh();
      else setError({ detail: res.problem.detail ?? res.problem.title ?? 'The upload failed.', errors: res.problem.errors });
    } catch {
      setError({ detail: 'The upload failed. Try again.' });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="flex flex-col items-end gap-2">
      <Button type="button" disabled={busy} onClick={() => input.current?.click()}>
        <FileSpreadsheet /> {busy ? 'Uploading…' : 'Upload partner spreadsheet'}
      </Button>
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        aria-label="Partner spreadsheet file"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      {error && (
        <div className="max-w-md">
          <ProblemAlert detail={error.detail} errors={error.errors} />
        </div>
      )}
    </div>
  );
}

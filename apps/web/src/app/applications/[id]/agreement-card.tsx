'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { signAgreement } from '../../actions';
import { Button } from '@/components/ui/button';
import { ProblemAlert } from '@/components/problem-alert';
import type { Agreement, ProblemDetails } from '@/lib/types';

/**
 * The agreement, the disclosure and the Sign button. One Idempotency-Key is kept per attempt: it survives an outage
 * (503) so Retry reuses it, and is replaced after any other refusal. A double click cannot sign twice.
 */
export function AgreementCard({ applicationId, agreement }: { applicationId: string; agreement: Agreement }) {
  const router = useRouter();
  const key = useRef<string>(crypto.randomUUID());
  const [ack, setAck] = useState(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  async function sign() {
    setProblem(null);
    setPending(true);
    try {
      const res = await signAgreement(applicationId, key.current, ack);
      if (!res.ok) {
        setProblem(res.problem);
        // A retryable outage keeps the key; any other answer was stored for it, so the next attempt needs a new one.
        if (res.problem.status !== 503) key.current = crypto.randomUUID();
      } else {
        router.refresh();
      }
    } catch {
      setProblem({ status: 0, title: "We couldn't reach the server", detail: 'Give it a moment and try again.' });
    }
    setPending(false);
  }

  return (
    <div className="space-y-4" data-testid="agreement-card">
      <iframe title="Loan agreement" sandbox="" srcDoc={agreement.html} className="h-80 w-full rounded-md border bg-white" />
      <fieldset className="space-y-2 rounded-md border p-3">
        <legend className="px-1 text-sm font-semibold">Disclosure statement</legend>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {agreement.disclosure.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
        <label className="flex items-start gap-2 pt-1 text-sm font-medium">
          <input type="checkbox" className="mt-0.5 size-4" checked={ack} disabled={pending} onChange={(e) => setAck(e.target.checked)} />
          <span>I have read and acknowledge the disclosure statement.</span>
        </label>
      </fieldset>
      {problem && <ProblemAlert problem={problem} />}
      <Button type="button" disabled={pending || !ack} onClick={sign}>
        {pending && <Loader2 className="animate-spin" aria-hidden />}
        {problem?.status === 503 ? 'Retry signing' : pending ? 'Signing…' : 'Sign agreement'}
      </Button>
    </div>
  );
}

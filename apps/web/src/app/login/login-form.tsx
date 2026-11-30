'use client';
import { useState } from 'react';
import { Loader2, LogIn } from 'lucide-react';
import { signIn } from '../actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ProblemAlert } from '@/components/problem-alert';
import type { ApplicantOption, ProblemDetails } from '@/lib/types';

function isRedirect(err: unknown): boolean {
  const digest = (err as { digest?: unknown } | null)?.digest;
  return typeof digest === 'string' && digest.startsWith('NEXT_REDIRECT');
}

/** Pick a seeded applicant and sign in (demo access, simulated: no password). */
export function LoginForm({ applicants }: { applicants: ApplicantOption[] }) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  async function choose(id: string) {
    setProblem(null);
    setPendingId(id);
    try {
      const p = await signIn(id);
      if (p) {
        setProblem(p);
        setPendingId(null);
      }
    } catch (err) {
      // A successful sign-in redirects: Next rejects the action promise with NEXT_REDIRECT and navigates.
      if (isRedirect(err)) return;
      setProblem({ status: 0, title: "We couldn't reach the server", detail: 'Give it a moment and try again.' });
      setPendingId(null);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-3">
        {problem && <ProblemAlert problem={problem} />}
        {applicants.length === 0 && <p className="text-sm text-muted-foreground">No applicants are available. Is the API running?</p>}
        <ul className="space-y-2" aria-label="Demo applicants">
          {applicants.map((a) => (
            <li key={a.id}>
              <Button type="button" variant="outline" className="w-full justify-between" disabled={pendingId !== null} onClick={() => choose(a.id)}>
                <span>{a.fullName}</span>
                {pendingId === a.id ? <Loader2 className="animate-spin" aria-hidden /> : <LogIn aria-hidden />}
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

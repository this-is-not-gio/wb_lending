'use client';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { signIn } from '../actions';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { ProblemAlert } from '@/components/legacy';
import { Mono } from '@/components/typography';
import { DEMO_STAFF } from '@/lib/config';
import { personaView } from '@/lib/personas';
import type { ProblemDetails } from '@/lib/types';

export function LoginPicker() {
  // Explicit pending state: it stays true through a successful sign-in (the server action
  // redirects away) and is cleared only when a problem comes back or the call throws.
  const [pending, setPending] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  async function choose(id: string) {
    setSelected(id);
    setProblem(null);
    setPending(true);
    try {
      const p = await signIn(id);
      if (p) {
        setProblem(p);
        setPending(false);
      }
    } catch {
      setProblem({ status: 0, title: 'Sign-in failed', detail: 'Could not reach the server. Try again.' });
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      {problem && <ProblemAlert {...problem} />}
      <div className="grid gap-4 sm:grid-cols-2" aria-busy={pending}>
        {DEMO_STAFF.map((s) => {
          const v = personaView(s);
          const signingIn = pending && selected === s.id;
          return (
            <button
              key={s.id}
              type="button"
              disabled={pending}
              onClick={() => void choose(s.id)}
              className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-left text-card-foreground shadow-sm outline-none transition hover:border-foreground/40 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className="flex items-center gap-3">
                <Avatar className="size-10">
                  <AvatarFallback className="bg-primary text-sm font-extrabold text-primary-foreground">
                    {v.initials}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0">
                  <span className="block truncate text-base font-bold">{s.name}</span>
                  <Badge variant="secondary" className="mt-1">
                    {v.roleLabel}
                  </Badge>
                </span>
              </span>
              <span className="text-sm text-muted-foreground">{v.blurb}</span>
              {v.limitLabel && <Mono className="text-xs font-semibold">{v.limitLabel}</Mono>}
              {signingIn && (
                <span className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" strokeWidth={1.8} aria-hidden="true" />
                  Signing in…
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

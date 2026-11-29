'use client';
import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { signInWithCredentials } from '../actions';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ProblemAlert } from '@/components/legacy';
import { Mono } from '@/components/typography';
import { DEMO_STAFF } from '@/lib/config';
import { DEMO_PASSWORD } from '@/lib/credentials';
import { personaView } from '@/lib/personas';
import type { ProblemDetails } from '@/lib/types';

export function LoginForm() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  // Stays true through a successful sign-in (the server action redirects away); cleared on a problem or throw.
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    setPending(true);
    try {
      const p = await signInWithCredentials(identifier, password);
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
    <div className="space-y-6">
      <form onSubmit={submit} className="space-y-4" aria-busy={pending}>
        {problem && <ProblemAlert {...problem} />}
        <div className="space-y-1.5">
          <label htmlFor="identifier" className="text-sm font-medium">
            Email or employee ID
          </label>
          <Input
            id="identifier"
            name="identifier"
            autoComplete="username"
            autoFocus
            required
            placeholder="name@whitebank.example or WB-1001"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            disabled={pending}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="password" className="text-sm font-medium">
            Password
          </label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={pending}
          />
        </div>
        <Button type="submit" className="w-full" disabled={pending}>
          {pending && <Loader2 className="animate-spin" strokeWidth={1.8} aria-hidden="true" />}
          {pending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <section aria-labelledby="demo-accounts" className="rounded-xl border bg-card p-4 text-card-foreground">
        <h2 id="demo-accounts" className="text-sm font-bold">
          Demo accounts
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Synthetic staff. Password for all: <Mono className="font-semibold">{DEMO_PASSWORD}</Mono>. Select one to fill the form.
        </p>
        <ul className="mt-3 divide-y">
          {DEMO_STAFF.map((s) => {
            const v = personaView(s);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setIdentifier(s.employeeId);
                    setPassword(DEMO_PASSWORD);
                    setProblem(null);
                  }}
                  className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60"
                >
                  <Avatar className="size-8">
                    <AvatarFallback className="bg-primary text-xs font-extrabold text-primary-foreground">
                      {v.initials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{s.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {v.roleLabel}
                      {v.limitLabel ? ` · ${v.limitLabel}` : ''}
                    </span>
                  </span>
                  <Mono className="text-xs text-muted-foreground">{s.employeeId}</Mono>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

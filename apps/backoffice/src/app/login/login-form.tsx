'use client';
import { useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2, LogIn, UsersRound } from 'lucide-react';
import { signIn, signInWithCredentials } from '../actions';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ProblemAlert } from '@/components/legacy';
import { DEMO_STAFF } from '@/lib/config';
import { personaView } from '@/lib/personas';
import type { ProblemDetails } from '@/lib/types';

function isRedirect(err: unknown): boolean {
  const digest = (err as { digest?: unknown } | null)?.digest;
  return typeof digest === 'string' && digest.startsWith('NEXT_REDIRECT');
}

export function LoginForm() {
  const [demoMode, setDemoMode] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [staffId, setStaffId] = useState('');
  // Stays true through a successful sign-in (the server action redirects away); cleared on a problem or throw.
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (demoMode && !staffId) return;
    setProblem(null);
    setPending(true);
    try {
      const p = await (demoMode ? signIn(staffId) : signInWithCredentials(identifier, password));
      if (p) {
        setProblem(p);
        setPending(false);
      }
    } catch (err) {
      // A successful sign-in redirects: Next rejects the action promise with a NEXT_REDIRECT error
      // and navigates. That is not a failure, so stay in the pending state while the page changes.
      if (isRedirect(err)) return;
      setProblem({
        status: 0,
        title: "We couldn't reach the server",
        detail: 'Give it a moment and try again.',
      });
      setPending(false);
    }
  }

  function toggleMode() {
    setDemoMode((m) => !m);
    setProblem(null);
  }

  return (
    <Card>
      <CardContent>
        <form onSubmit={submit} className="space-y-4" aria-busy={pending}>
          {problem && <ProblemAlert {...problem} />}
          {demoMode ? (
            <div className="space-y-1.5">
              <Select value={staffId} onValueChange={setStaffId} disabled={pending}>
                <SelectTrigger
                  id="demo-account"
                  aria-label="Demo account"
                  className="w-full data-[size=default]:h-auto *:data-[slot=select-value]:line-clamp-none"
                >
                  <SelectValue placeholder="Choose who you want to be today" />
                </SelectTrigger>
                <SelectContent>
                  {DEMO_STAFF.map((s) => {
                    const v = personaView(s);
                    return (
                      <SelectItem key={s.id} value={s.id}>
                        <span className="flex flex-row items-center gap-3">
                          <Avatar className="size-8">
                            <AvatarFallback className="bg-primary text-xs font-extrabold text-primary-foreground">
                              {v.initials}
                            </AvatarFallback>
                          </Avatar>
                          <span className="flex min-w-0 flex-col text-left">
                            <span className="truncate text-sm font-semibold text-foreground">{s.name}</span>
                            <span className="truncate text-xs text-muted-foreground">{v.roleLabel}</span>
                          </span>
                        </span>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <>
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
            </>
          )}
          <Button type="submit" className="w-full" disabled={pending || (demoMode && !staffId)}>
            {pending ? (
              <Loader2 className="animate-spin" strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <LogIn strokeWidth={1.8} aria-hidden="true" />
            )}
            {pending ? 'Signing you in…' : 'Sign in'}
          </Button>
          <Button type="button" variant="outline" className="w-full" disabled={pending} onClick={toggleMode}>
            {demoMode ? (
              <ArrowLeft strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <UsersRound strokeWidth={1.8} aria-hidden="true" />
            )}
            {demoMode ? 'Use email or employee ID' : 'Sign in as employee'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

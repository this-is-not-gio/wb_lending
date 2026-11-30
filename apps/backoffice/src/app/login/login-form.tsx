'use client';
import { useState, type FormEvent } from 'react';
import { Loader2, LogIn, UserRound, UsersRound } from 'lucide-react';
import { signIn, signInCustomer } from '../actions';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ProblemAlert } from '@/components/legacy';
import { DEMO_STAFF } from '@/lib/config';
import { personaView } from '@/lib/personas';
import type { ProblemDetails } from '@/lib/types';

function isRedirect(err: unknown): boolean {
  const digest = (err as { digest?: unknown } | null)?.digest;
  return typeof digest === 'string' && digest.startsWith('NEXT_REDIRECT');
}

type Mode = 'employee' | 'customer';
export interface CustomerOption {
  id: string;
  fullName: string;
}

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');

/** One row layout for the option, the chosen value and the empty state, so they all look alike. */
function Row({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <span className="flex flex-row items-center gap-3">
      <Avatar className="size-8">{children}</Avatar>
      <span className="flex min-w-0 flex-col text-left">
        <span className="truncate text-sm font-semibold text-foreground">{title}</span>
        <span className="truncate text-xs text-muted-foreground">{sub}</span>
      </span>
    </span>
  );
}

/** One sign-in page for everyone, opening on the customer select. Only the options change with the audience. */
export function LoginForm({ customers = [] }: { customers?: CustomerOption[] }) {
  const [mode, setMode] = useState<Mode>('customer');
  const [accountId, setAccountId] = useState('');
  // Stays true through a successful sign-in (the server action redirects away); cleared on a problem or throw.
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!accountId) return;
    setProblem(null);
    setPending(true);
    try {
      const p = await (mode === 'customer' ? signInCustomer(accountId) : signIn(accountId));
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

  function choose(next: Mode) {
    setMode(next);
    setAccountId('');
    setProblem(null);
  }

  const options: { id: string; name: string; sub: string; initials: string }[] =
    mode === 'customer'
      ? customers.map((c) => ({ id: c.id, name: c.fullName, sub: 'Customer', initials: initialsOf(c.fullName) }))
      : DEMO_STAFF.map((s) => {
          const v = personaView(s);
          return { id: s.id, name: s.name, sub: v.roleLabel, initials: v.initials };
        });

  const emptyTitle = mode === 'customer' ? 'Choose a customer' : 'Choose an employee';
  const emptySub = 'Who you want to be today';
  const other: Mode = mode === 'customer' ? 'employee' : 'customer';

  return (
    <Card>
      <CardContent>
        <form onSubmit={submit} className="space-y-4" aria-busy={pending}>
          {problem && <ProblemAlert {...problem} />}
          <div className="space-y-1.5">
            <Select value={accountId} onValueChange={setAccountId} disabled={pending}>
              <SelectTrigger
                id="demo-account"
                aria-label={mode === 'customer' ? 'Customer account' : 'Demo account'}
                className="w-full data-[size=default]:h-auto *:data-[slot=select-value]:line-clamp-none"
              >
                <SelectValue
                  placeholder={
                    <Row title={emptyTitle} sub={emptySub}>
                      <AvatarFallback className="bg-muted text-muted-foreground">
                        <UserRound className="size-4" strokeWidth={1.8} aria-hidden="true" />
                      </AvatarFallback>
                    </Row>
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {options.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    <Row title={o.name} sub={o.sub}>
                      <AvatarFallback className="bg-primary text-xs font-extrabold text-primary-foreground">{o.initials}</AvatarFallback>
                    </Row>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" className="w-full" disabled={pending || !accountId}>
            {pending ? (
              <Loader2 className="animate-spin" strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <LogIn strokeWidth={1.8} aria-hidden="true" />
            )}
            {pending ? 'Signing you in…' : 'Sign in'}
          </Button>
          <Button type="button" variant="outline" className="w-full" disabled={pending} onClick={() => choose(other)}>
            <UsersRound strokeWidth={1.8} aria-hidden="true" />
            {other === 'employee' ? 'Sign in as employee' : 'Sign in as customer'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

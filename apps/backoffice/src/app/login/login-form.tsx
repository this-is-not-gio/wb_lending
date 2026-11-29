'use client';
import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { signInWithCredentials } from '../actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ProblemAlert } from '@/components/legacy';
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
    <Card>
      <CardContent>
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
      </CardContent>
    </Card>
  );
}

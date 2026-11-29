'use client';
import { useState, useTransition } from 'react';
import { signIn } from '../actions';
import { DEMO_STAFF, ROLE_LABELS } from '@/lib/config';
import { ProblemAlert } from '@/components/legacy';
import type { ProblemDetails } from '@/lib/types';

export function LoginPicker() {
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState<string | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  return (
    <div className="space-y-4">
      {problem && <ProblemAlert {...problem} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {DEMO_STAFF.map((s) => (
          <button
            key={s.id}
            disabled={pending}
            onClick={() => {
              setSelected(s.id);
              setProblem(null);
              start(async () => {
                const p = await signIn(s.id);
                if (p) setProblem(p);
              });
            }}
            className="rounded-lg border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-accent-600 hover:shadow disabled:opacity-60"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-accent-600">{ROLE_LABELS[s.role]}</p>
            <p className="mt-1 text-lg font-semibold">{s.name}</p>
            <p className="mt-1 text-sm text-slate-600">{s.blurb}</p>
            {pending && selected === s.id && <p className="mt-2 text-xs text-slate-500">Signing in…</p>}
          </button>
        ))}
      </div>
    </div>
  );
}

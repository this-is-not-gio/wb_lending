'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createRuleSetDraft } from '@/app/admin/config-actions';
import { ProblemAlert } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import type { ProblemDetails } from '@/lib/types';

/** Starts the next rule-set draft (prefilled from the latest published version) and opens it. */
export function NewRuleSetDraft() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  return (
    <div className="flex flex-col items-end gap-2">
      <Button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setProblem(null);
            const res = await createRuleSetDraft();
            if (res.ok) router.push(`/admin/policies/${res.data.version}`);
            else setProblem(res.problem);
          })
        }
      >
        New draft
      </Button>
      {problem && <ProblemAlert title="Could not start a draft" detail={problem.detail ?? problem.title} />}
    </div>
  );
}

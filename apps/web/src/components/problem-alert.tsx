import type { ProblemDetails } from '@/lib/types';

/** One problem-details body, in plain language. Used by every portal form. */
export function ProblemAlert({ problem }: { problem: Pick<ProblemDetails, 'title' | 'detail' | 'errors' | 'status'> }) {
  return (
    <div role="alert" className="rounded-md border border-danger/30 bg-danger-bg p-3 text-sm text-danger">
      <p className="font-semibold">{problem.detail ?? problem.title ?? 'Something went wrong.'}</p>
      {problem.errors && problem.errors.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {problem.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

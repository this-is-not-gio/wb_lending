'use client';
import { ProblemAlert, Button } from '@/components/ui';

export default function CasesError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="space-y-4">
      <ProblemAlert title="Something went wrong" detail={error.message} />
      <Button variant="outline" onClick={reset}>Try again</Button>
    </div>
  );
}

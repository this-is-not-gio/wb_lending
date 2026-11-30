'use client';
import { ProblemAlert } from '@/components/legacy';
import { Button } from '@/components/ui/button';

export default function DisbursementsError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="space-y-4">
      <ProblemAlert title="Something went wrong" detail={error.message} />
      <Button variant="outline" onClick={reset}>Try again</Button>
    </div>
  );
}

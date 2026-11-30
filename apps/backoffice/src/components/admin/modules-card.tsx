'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setModule } from '@/app/actions';
import { ProblemAlert } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import type { ProblemDetails, TenantModuleState } from '@/lib/types';

/** One switch per optional module. Turning off asks first; the switch always shows the stored state. */
export function ModulesCard({ modules }: { modules: TenantModuleState[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<TenantModuleState | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  function apply(m: TenantModuleState, enabled: boolean) {
    setProblem(null);
    startTransition(async () => {
      const res = await setModule(m.key, enabled);
      if (res.ok) router.refresh();
      else setProblem(res.problem);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Modules</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {problem && <ProblemAlert title="Change refused" detail={problem.detail ?? problem.title} errors={problem.errors} />}
        <ul className="divide-y">
          {modules.map((m) => (
            <li key={m.key} className="flex items-center justify-between gap-4 py-3" data-testid="module-row">
              <div>
                <p className="font-semibold">{m.label}</p>
                <p className="text-sm text-muted-foreground">{m.description}</p>
              </div>
              <Switch
                aria-label={m.label}
                checked={m.enabled}
                disabled={pending}
                onCheckedChange={(next) => (next ? apply(m, true) : setConfirming(m))}
              />
            </li>
          ))}
        </ul>
      </CardContent>
      <Dialog open={confirming !== null} onOpenChange={(open) => !open && setConfirming(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Turn off {confirming?.label}?</DialogTitle>
            <DialogDescription>Its screens leave the navigation for everyone. Existing records are kept.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button
              type="button"
              onClick={() => {
                const m = confirming;
                setConfirming(null);
                if (m) apply(m, false);
              }}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

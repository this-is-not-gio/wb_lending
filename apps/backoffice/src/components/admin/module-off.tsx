import { Power } from 'lucide-react';

export const MODULE_DISABLED = '/problems/module-disabled';

/** Shown instead of a module's page while the tenant administrator has the module turned off. */
export function ModuleOff() {
  return (
    <div role="status" className="mx-auto max-w-md rounded-lg border bg-card px-6 py-12 text-center shadow-sm">
      <Power className="mx-auto mb-3 size-6 text-muted-foreground" aria-hidden />
      <p className="text-sm text-muted-foreground">This module is turned off. Ask your tenant administrator to turn it on.</p>
    </div>
  );
}

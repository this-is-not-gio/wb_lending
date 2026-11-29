import { PageHeader } from '@/components/typography';

/** Shown when the API refuses the workspace (403) for this role. The API is what enforces it. */
export function WorkspaceForbidden() {
  return (
    <div className="space-y-6">
      <PageHeader title="Closing and booking" description="This section is for loan operations and the loan operations supervisor." />
      <div role="alert" className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
        <p className="font-semibold">Not available for your role</p>
        <p className="mt-1 text-sm text-muted-foreground">Ask a loan operations user to handle booking.</p>
      </div>
    </div>
  );
}

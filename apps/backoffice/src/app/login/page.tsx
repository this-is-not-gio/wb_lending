import { Info } from 'lucide-react';
import { Logo } from '@/components/brand/logo';
import { LoginPicker } from './picker';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  return (
    <div className="grid min-h-screen grid-cols-1 min-[860px]:grid-cols-[minmax(320px,5fr)_7fr]">
      <aside className="flex flex-col justify-between gap-6 bg-sidebar px-6 py-5 text-white min-[860px]:px-12 min-[860px]:py-12">
        <div className="space-y-4 min-[860px]:space-y-8">
          <Logo size={56} withWordmark />
          <p className="hidden max-w-xs text-lg leading-snug text-sidebar-foreground min-[860px]:block">
            Loan origination, decisioning and booking for WhiteBank staff.
          </p>
        </div>
        <p className="w-fit rounded-md bg-info/30 px-3 py-1.5 text-xs font-semibold text-white">
          Simulated environment · synthetic data only
        </p>
      </aside>
      <main className="flex items-center bg-background px-4 py-10 min-[860px]:px-12">
        <div className="mx-auto w-full max-w-2xl space-y-6">
          <div>
            <h1 className="text-2xl font-extrabold tracking-[-0.02em]">Sign in to the staff console</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Choose a demo persona. Each one has the permissions of that role, enforced by the server.
            </p>
          </div>
          {expired && (
            <p
              role="status"
              className="flex items-start gap-2 rounded-md border border-info/30 bg-info-bg p-3 text-sm text-info"
            >
              <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
              Your session ended. Choose a persona to sign in again.
            </p>
          )}
          <LoginPicker />
        </div>
      </main>
    </div>
  );
}

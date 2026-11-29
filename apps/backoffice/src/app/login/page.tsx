import { Logo } from '@/components/brand/logo';
import { LoginForm } from './login-form';

export default function LoginPage() {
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
        <div className="mx-auto w-full max-w-md space-y-6">
          <div>
            <h1 className="text-2xl font-extrabold tracking-[-0.02em]">Welcome back</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Sign in to review, approve and book loans. What you can do depends on your role.
            </p>
          </div>
          <LoginForm />
        </div>
      </main>
    </div>
  );
}

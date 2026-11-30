import { redirect } from 'next/navigation';
import { listApplicants } from '@/lib/api';
import { Logo } from '@/components/brand/logo';
import { LoginForm } from './login-form';

export default async function LoginPage() {
  // One sign-in page for everyone: when the staff console's login is configured, customers use it too.
  if (process.env.LOGIN_URL) redirect(process.env.LOGIN_URL);
  const applicants = await listApplicants();
  return (
    <div className="grid min-h-screen grid-cols-1 min-[860px]:grid-cols-[minmax(320px,5fr)_7fr]">
      <aside className="flex flex-col justify-between gap-6 bg-sidebar px-6 py-5 text-white min-[860px]:px-12 min-[860px]:py-12">
        <Logo size={56} withWordmark />
        <p className="w-fit rounded-md bg-info/30 px-3 py-1.5 text-xs font-semibold text-white">Simulated environment · synthetic data only</p>
      </aside>
      <main className="flex items-center bg-background px-4 py-10 min-[860px]:px-12">
        <div className="mx-auto w-full max-w-md space-y-6">
          <div>
            <h1 className="text-2xl font-extrabold tracking-[-0.02em]">Welcome</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Apply for a loan, answer requests and sign your agreement. Demo access: choose who you want to be today. There is no password.
            </p>
          </div>
          <LoginForm applicants={applicants} />
        </div>
      </main>
    </div>
  );
}

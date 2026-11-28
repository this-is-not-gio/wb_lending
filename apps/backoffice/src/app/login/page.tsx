import { LoginPicker } from './picker';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <div className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-accent-600">WhiteBank Lending</p>
        <h1 className="mt-1 text-2xl font-semibold">Staff console sign-in</h1>
        <p className="mt-3 inline-block rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-sm text-amber-900">
          Demo access (simulated) — choose a seeded staff member. No real credentials or providers are used.
        </p>
        {expired && <p className="mt-3 text-sm text-slate-600">Your session expired or is invalid. Please sign in again.</p>}
      </div>
      <LoginPicker />
    </main>
  );
}

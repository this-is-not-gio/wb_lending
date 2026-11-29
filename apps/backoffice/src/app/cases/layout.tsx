import Link from 'next/link';
import { getMe } from '@/lib/api';
import { ROLE_LABELS } from '@/lib/config';
import { signOut } from '../actions';
import { Button } from '@/components/legacy';

export default async function CasesLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  return (
    <div>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/cases" className="font-semibold">
            <span className="text-accent-600">WhiteBank</span> Lending
          </Link>
          <div className="flex items-center gap-4">
            <div className="text-right text-sm">
              <p className="font-medium">{me.name}</p>
              <p className="text-xs text-slate-500">{ROLE_LABELS[me.role] ?? me.role}</p>
            </div>
            <form action={signOut}>
              <Button variant="outline" type="submit">Sign out</Button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}

import Link from 'next/link';
import { getMe } from '@/lib/api';
import { signOut } from '../actions';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  return (
    <div className="min-h-screen bg-background">
      <header className="bg-sidebar text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/applications" aria-label="My applications">
            <Logo size={36} withWordmark />
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span data-testid="portal-user">{me.name}</span>
            <form action={signOut}>
              <Button type="submit" variant="secondary" size="sm">Sign out</Button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">{children}</main>
    </div>
  );
}

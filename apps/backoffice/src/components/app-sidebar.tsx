import Link from 'next/link';
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader } from '@/components/shadcn/sidebar';
import { Button } from '@/components/shadcn/button';
import { bankInitials, ROLE_LABELS } from '@/lib/config';
import type { User } from '@/lib/types';

/**
 * Minimal shell so the header trigger has something to toggle. Navigation items
 * arrive with the sidebar change; the footer keeps Sign out reachable.
 */
export function AppSidebar({ user, signOut }: { user: User; signOut: () => void | Promise<void> }) {
  return (
    <Sidebar>
      <SidebarHeader className="px-4 py-3">
        <Link href="/cases" className="font-semibold">
          <span className="text-accent-600">WhiteBank</span> Lending
        </Link>
      </SidebarHeader>
      <SidebarContent />
      <SidebarFooter className="gap-3 border-t border-sidebar-border p-4">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-full bg-ink-800 text-xs font-bold text-white"
          >
            {bankInitials(user.name)}
          </span>
          <div className="min-w-0 text-sm">
            <p className="truncate font-medium">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{ROLE_LABELS[user.role] ?? user.role}</p>
          </div>
        </div>
        <form action={signOut}>
          <Button type="submit" variant="outline" className="w-full">
            Sign out
          </Button>
        </form>
      </SidebarFooter>
    </Sidebar>
  );
}

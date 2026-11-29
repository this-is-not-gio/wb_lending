'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AlarmClock, FilePlus2, FolderOpen, LogOut } from 'lucide-react';
import { signOut } from '@/app/actions';
import { Logo } from '@/components/brand/logo';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import { ROLE_LABELS } from '@/lib/config';
import { initials } from '@/lib/initials';
import { isActive, navItems, type NavItem } from '@/lib/nav';
import type { Role } from '@/lib/types';

const ICONS: Record<NavItem['icon'], typeof FolderOpen> = { cases: FolderOpen, new: FilePlus2, collections: AlarmClock };

export function AppSidebar({ name, role }: { name: string; role: Role }) {
  const pathname = usePathname();
  return (
    <Sidebar>
      <SidebarHeader className="px-4 py-5 text-white">
        <Link href="/cases" aria-label="WhiteBank Lending home">
          <Logo withWordmark />
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems(role).map((item) => {
                const Icon = ICONS[item.icon];
                const active = isActive(item.href, pathname);
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      className="text-white/55 hover:text-white data-[active=true]:font-semibold data-[active=true]:text-white"
                    >
                      <Link href={item.href} aria-current={active ? 'page' : undefined}>
                        <Icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="gap-3 border-t border-sidebar-border p-3">
        <div className="flex items-center gap-2.5 px-1.5 py-1" data-slot="sidebar-user">
          <Avatar className="size-10">
            <AvatarFallback className="bg-white/15 text-sm font-extrabold text-white">
              {initials(name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-white">{name}</p>
            <p className="mt-0.5 truncate text-xs text-white/50">{ROLE_LABELS[role] ?? role}</p>
          </div>
          <form action={signOut}>
            <Button
              type="submit"
              variant="ghost"
              size="icon"
              aria-label="Switch role"
              title="Switch role"
              className="text-white/60 hover:bg-white/10 hover:text-white"
            >
              <LogOut />
            </Button>
          </form>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FilePlus2, FolderOpen, LogOut } from 'lucide-react';
import { signOut } from '@/app/actions';
import { Logo } from '@/components/brand/logo';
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
import { isActive, navItems, type NavItem } from '@/lib/nav';
import type { Role } from '@/lib/types';

const ICONS: Record<NavItem['icon'], typeof FolderOpen> = { cases: FolderOpen, new: FilePlus2 };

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
                      className="text-white/55 hover:bg-white/10 hover:text-white data-[active=true]:bg-white data-[active=true]:font-semibold data-[active=true]:text-[#2d2d3d] data-[active=true]:shadow-sm data-[active=true]:hover:bg-white data-[active=true]:hover:text-[#2d2d3d]"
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
      <SidebarFooter className="gap-3 p-4">
        <div className="text-sm">
          <p className="font-semibold text-white">{name}</p>
          <p className="text-xs">{ROLE_LABELS[role] ?? role}</p>
        </div>
        <form action={signOut}>
          <Button
            type="submit"
            variant="outline"
            size="sm"
            className="w-full border-sidebar-border bg-transparent text-white hover:bg-sidebar-accent hover:text-white"
          >
            <LogOut />
            Switch role
          </Button>
        </form>
      </SidebarFooter>
    </Sidebar>
  );
}

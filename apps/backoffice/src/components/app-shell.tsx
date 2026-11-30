import { AppSidebar } from '@/components/app-sidebar';
import { BreadcrumbTailProvider } from '@/components/site-header/breadcrumbs';
import { SiteHeader } from '@/components/site-header/site-header';
import { ScrollArea } from '@/components/ui/scroll-area';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { DegradedServicesBanner } from '@/components/degraded-services-banner';
import { getDegradedServices, getMe, listDrafts } from '@/lib/api';
import { unresolvedDrafts } from '@/lib/intake-badge';

/** Sidebar, header and scrolling content frame shared by every signed-in section (cases, booking, disbursements). */
export async function AppShell({ children }: { children: React.ReactNode }) {
  const [me, degraded] = await Promise.all([getMe(), getDegradedServices()]);
  // Cosmetic hint for the intake entry: a failed lookup must never break the page, so it just shows no badge.
  const intakeToResolve = me.role === 'LOAN_OFFICER' ? unresolvedDrafts(await listDrafts().catch(() => [])) : 0;
  return (
    <SidebarProvider>
      <AppSidebar name={me.name} role={me.role} enabledModules={me.enabledModules} badges={{ '/intake': intakeToResolve }} />
      <BreadcrumbTailProvider>
        <SidebarInset className="h-svh min-w-0 overflow-hidden">
          <SiteHeader />
          <ScrollArea className="min-h-0 flex-1">
            <DegradedServicesBanner services={degraded} />
            <div className="w-full px-4 py-8 md:px-6 lg:px-8">{children}</div>
          </ScrollArea>
        </SidebarInset>
      </BreadcrumbTailProvider>
    </SidebarProvider>
  );
}

import { AppSidebar } from '@/components/app-sidebar';
import { BreadcrumbTailProvider } from '@/components/site-header/breadcrumbs';
import { SiteHeader } from '@/components/site-header/site-header';
import { ScrollArea } from '@/components/ui/scroll-area';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { DegradedServicesBanner } from '@/components/degraded-services-banner';
import { getDegradedServices, getMe } from '@/lib/api';

/** Sidebar, header and scrolling content frame shared by every signed-in section (cases, booking, disbursements). */
export async function AppShell({ children }: { children: React.ReactNode }) {
  const [me, degraded] = await Promise.all([getMe(), getDegradedServices()]);
  return (
    <SidebarProvider>
      <AppSidebar name={me.name} role={me.role} enabledModules={me.enabledModules} />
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

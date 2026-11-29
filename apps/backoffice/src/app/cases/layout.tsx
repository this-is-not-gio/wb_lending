import { AppSidebar } from '@/components/app-sidebar';
import { BreadcrumbTailProvider } from '@/components/site-header/breadcrumbs';
import { SiteHeader } from '@/components/site-header/site-header';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { getMe } from '@/lib/api';

export default async function CasesLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  return (
    <SidebarProvider>
      <AppSidebar name={me.name} role={me.role} />
      <BreadcrumbTailProvider>
        <SidebarInset>
          <SiteHeader />
          <main className="mx-auto w-full max-w-6xl px-4 py-8">{children}</main>
        </SidebarInset>
      </BreadcrumbTailProvider>
    </SidebarProvider>
  );
}

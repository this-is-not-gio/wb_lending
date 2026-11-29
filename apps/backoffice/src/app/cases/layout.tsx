import { getMe } from '@/lib/api';
import { AppSidebar } from '@/components/app-sidebar';
import { SidebarInset, SidebarProvider } from '@/components/shadcn/sidebar';
import { BreadcrumbTailProvider } from '@/components/site-header/breadcrumbs';
import { SiteHeader } from '@/components/site-header/site-header';
import { signOut } from '../actions';

export default async function CasesLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  return (
    <SidebarProvider>
      <AppSidebar user={me} signOut={signOut} />
      <BreadcrumbTailProvider>
        <SidebarInset className="bg-slate-50">
          <SiteHeader />
          <div className="mx-auto w-full max-w-6xl px-4 py-8">{children}</div>
        </SidebarInset>
      </BreadcrumbTailProvider>
    </SidebarProvider>
  );
}

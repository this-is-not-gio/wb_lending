import { SidebarTrigger } from '@/components/ui/sidebar';
import { BankIdentity } from './bank-identity';
import { Breadcrumbs } from './breadcrumbs';
import { HeaderSearch } from './header-search';

/**
 * Three-column grid so the search is centered in the header regardless of the
 * widths of the left and right groups (design.md decision 2).
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 grid grid-cols-[auto_1fr] items-center gap-3 border-b border-hairline bg-white px-4 py-3 nav:px-6 search:grid-cols-[1fr_minmax(0,360px)_1fr]">
      <div className="flex min-w-0 items-center gap-3">
        <SidebarTrigger
          aria-label="Toggle navigation"
          className="size-[34px] rounded-[10px] border border-hairline text-foreground hover:bg-background focus-visible:ring-[3px] focus-visible:ring-ring/40"
        />
        <Breadcrumbs />
      </div>
      <HeaderSearch />
      <div className="flex justify-self-end">
        <BankIdentity />
      </div>
    </header>
  );
}

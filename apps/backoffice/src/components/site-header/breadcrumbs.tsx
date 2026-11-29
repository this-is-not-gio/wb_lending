'use client';
import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { resolveBreadcrumb } from '@/lib/routes';

const TailContext = React.createContext<{ tail?: string; setTail: (t?: string) => void }>({ setTail: () => {} });

/** Holds the detail-page tail (e.g. application reference) so the header needs no second API call. */
export function BreadcrumbTailProvider({ children }: { children: React.ReactNode }) {
  const [tail, setTail] = React.useState<string>();
  const value = React.useMemo(() => ({ tail, setTail }), [tail]);
  return <TailContext.Provider value={value}>{children}</TailContext.Provider>;
}

/** Rendered by a detail page (server component) to name the current record in the breadcrumb. */
export function BreadcrumbTail({ reference }: { reference: string }) {
  const { setTail } = React.useContext(TailContext);
  React.useEffect(() => {
    setTail(reference);
    return () => setTail(undefined);
  }, [reference, setTail]);
  return null;
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const { tail } = React.useContext(TailContext);
  const crumb = resolveBreadcrumb(pathname, tail);
  if (!crumb) return null;
  return (
    <Breadcrumb className="hidden min-w-0 nav:block">
      <BreadcrumbList className="flex-nowrap gap-2 text-sm text-muted-foreground sm:gap-2">
        <BreadcrumbItem>{crumb.group}</BreadcrumbItem>
        {crumb.items.map((item) => (
          <React.Fragment key={item.label}>
            <BreadcrumbSeparator className="text-crumb-sep [&>svg]:hidden">/</BreadcrumbSeparator>
            <BreadcrumbItem className="min-w-0">
              {item.current ? (
                <BreadcrumbPage className="truncate font-bold text-foreground">{item.label}</BreadcrumbPage>
              ) : (
                <BreadcrumbLink asChild>
                  <Link
                    href={item.href!}
                    className="rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
                  >
                    {item.label}
                  </Link>
                </BreadcrumbLink>
              )}
            </BreadcrumbItem>
          </React.Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

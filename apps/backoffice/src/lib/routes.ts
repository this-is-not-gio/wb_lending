export interface RouteEntry {
  pattern: string; // exact path, or with a [id] segment
  group: string;
  label: string;
  /** Parent page shown before the detail tail (detail screens only). */
  parent?: { label: string; href: string };
  /** True when the last crumb is a per-record value supplied by the page. */
  detail?: boolean;
}

/** Single route registry: adding a screen means adding one entry. */
export const ROUTES: RouteEntry[] = [
  { pattern: '/cases', group: 'Loan Application', label: 'All applications' },
  { pattern: '/cases/new', group: 'Loan Application', label: 'New application' },
  { pattern: '/intake', group: 'Loan Application', label: 'Email and file intake' },
  { pattern: '/booking', group: 'Closing and booking', label: 'Booking' },
  { pattern: '/booking/exceptions', group: 'Closing and booking', label: 'Booking exceptions' },
  { pattern: '/disbursements', group: 'Closing and booking', label: 'Disbursements' },
  { pattern: '/committee', group: 'Loan Application', label: 'Credit committee' },
  { pattern: '/compliance/aml-escalations', group: 'Compliance', label: 'AML escalations' },
  { pattern: '/collections', group: 'Collections', label: 'Collector queue' },
  { pattern: '/collections/restructures', group: 'Collections', label: 'Restructuring' },
  { pattern: '/collections/write-offs', group: 'Collections', label: 'Write-offs' },
  { pattern: '/restructuring', group: 'Collections', label: 'Restructuring' },
  { pattern: '/write-offs', group: 'Collections', label: 'Write-offs' },
  { pattern: '/admin/integrations', group: 'Configuration', label: 'Integrations' },
  { pattern: '/admin/products', group: 'Configuration', label: 'Products' },
  { pattern: '/admin/products/new', group: 'Configuration', label: 'New product' },
  { pattern: '/admin/products/[code]', group: 'Configuration', label: 'Product', parent: { label: 'Products', href: '/admin/products' }, detail: true },
  { pattern: '/admin/policies', group: 'Configuration', label: 'Policies' },
  { pattern: '/admin/policies/[version]', group: 'Configuration', label: 'Rule set', parent: { label: 'Policies', href: '/admin/policies' }, detail: true },
  {
    pattern: '/cases/[id]',
    group: 'Loan Application',
    label: 'Application',
    parent: { label: 'All applications', href: '/cases' },
    detail: true,
  },
  {
    pattern: '/collections/[loanId]',
    group: 'Collections',
    label: 'Loan',
    parent: { label: 'Collector queue', href: '/collections' },
    detail: true,
  },
];

export interface Crumb {
  label: string;
  href?: string;
  current?: boolean;
}

export interface Breadcrumb {
  group: string;
  items: Crumb[];
}

function matches(pattern: string, pathname: string): boolean {
  const p = pattern.split('/');
  const a = pathname.replace(/\/+$/, '').split('/');
  return p.length === a.length && p.every((seg, i) => (seg.startsWith('[') ? a[i] !== '' : seg === a[i]));
}

/** Static routes win over dynamic ones ("/cases/new" before "/cases/[id]"). Unknown → null. */
export function resolveBreadcrumb(pathname: string, tail?: string): Breadcrumb | null {
  const sorted = [...ROUTES].sort((x, y) => Number(x.pattern.includes('[')) - Number(y.pattern.includes('[')));
  const route = sorted.find((r) => matches(r.pattern, pathname));
  if (!route) return null;
  if (route.detail && route.parent) {
    return {
      group: route.group,
      items: [
        { label: route.parent.label, href: route.parent.href },
        { label: tail ?? route.label, current: true },
      ],
    };
  }
  return { group: route.group, items: [{ label: route.label, current: true }] };
}

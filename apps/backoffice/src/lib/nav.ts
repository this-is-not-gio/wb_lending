import type { Role } from './types';

export interface NavItem {
  label: string;
  href: string;
  icon: 'cases' | 'new' | 'book' | 'alert' | 'send' | 'collections' | 'committee' | 'restructuring' | 'writeoff' | 'plug' | 'upload' | 'compliance' | 'tenant' | 'users' | 'audit' | 'products' | 'policy';
  /** Section heading; items without one sit in the unlabelled first section. */
  group?: string;
  /** Optional module that owns this entry; hidden for everyone while the module is off (cosmetic: the API answers 404). */
  module?: 'COLLECTIONS' | 'EMAIL_INTAKE';
}

/** Both optional modules on: what the sidebar shows when no module list is given. */
export const ALL_MODULES: readonly string[] = ['COLLECTIONS', 'EMAIL_INTAKE'];

/**
 * Sidebar entries for a role. Pure data so it can be unit tested.
 * Hiding "New application", "Email and file intake", "Credit committee" and the "Closing and booking" group is cosmetic: the API enforces who may do what.
 */
export function navItems(role: Role, enabledModules: readonly string[] = ALL_MODULES): NavItem[] {
  return roleItems(role).filter((i) => !i.module || enabledModules.includes(i.module));
}

function roleItems(role: Role): NavItem[] {
  // Credit risk configures products and policy only (the API refuses everything else).
  if (role === 'CREDIT_RISK') return configItems();
  if (role === 'COLLECTIONS') {
    // The collector works the queue, then follows restructure requests and write-offs (their own lists under /collections).
    return [
      { label: 'Collections', href: '/collections', icon: 'collections', group: 'Collections', module: 'COLLECTIONS' },
      { label: 'Restructuring', href: '/collections/restructures', icon: 'restructuring', group: 'Collections', module: 'COLLECTIONS' },
      { label: 'Write-offs', href: '/collections/write-offs', icon: 'writeoff', group: 'Collections', module: 'COLLECTIONS' },
    ];
  }
  // The tenant administrator reaches no case routes (the API refuses them), so Work queues is not offered.
  if (role === 'TENANT_ADMIN') {
    const group = 'Configuration';
    return [
      ...configItems(),
      { label: 'Integrations', href: '/admin/integrations', icon: 'plug', group },
      { label: 'Tenant settings', href: '/admin/tenant', icon: 'tenant', group },
      { label: 'Users and roles', href: '/admin/users', icon: 'users', group },
      { label: 'Audit log', href: '/admin/audit', icon: 'audit', group },
    ];
  }
  const application = 'Loan Application';
  const items: NavItem[] = [{ label: 'Work queues', href: '/cases', icon: 'cases', group: application }];
  if (role === 'LOAN_OFFICER') {
    items.push(
      { label: 'New application', href: '/cases/new', icon: 'new', group: application },
      { label: 'Email and file intake', href: '/intake', icon: 'upload', group: application, module: 'EMAIL_INTAKE' },
    );
  }
  // Compliance reads cases and AML escalations; it has no actions (cosmetic: the API enforces read-only).
  if (role === 'COMPLIANCE') items.push({ label: 'AML escalations', href: '/compliance/aml-escalations', icon: 'compliance', group: 'Compliance' }, ...configItems());
  if (role === 'APPROVER') items.push({ label: 'Credit committee', href: '/committee', icon: 'committee', group: application });
  // Approvers decide restructure requests (cosmetic: the API enforces the role). Restructuring and write-offs are Collections sub-features, so they follow its flag.
  if (role === 'APPROVER') items.push({ label: 'Restructuring', href: '/restructuring', icon: 'restructuring', group: 'Collections', module: 'COLLECTIONS' });
  // ...and write-off recommendations (cosmetic: the API enforces role, maker-checker and authority).
  if (role === 'APPROVER') items.push({ label: 'Write-offs', href: '/write-offs', icon: 'writeoff', group: 'Collections', module: 'COLLECTIONS' });
  if (role === 'LOAN_OPS' || role === 'LOAN_OPS_SUPERVISOR') {
    const group = 'Closing and booking';
    items.push(
      { label: 'Booking', href: '/booking', icon: 'book', group },
      { label: 'Booking exceptions', href: '/booking/exceptions', icon: 'alert', group },
      { label: 'Disbursements', href: '/disbursements', icon: 'send', group },
    );
  }
  return items;
}

/** Products and Policies: shown to the tenant administrator, credit risk and compliance (compliance reads only; the API enforces it). */
function configItems(): NavItem[] {
  const group = 'Configuration';
  return [
    { label: 'Products', href: '/admin/products', icon: 'products', group },
    { label: 'Policies', href: '/admin/policies', icon: 'policy', group },
  ];
}

/** Where a role lands after sign-in. */
export function homeFor(role: Role): string {
  if (role === 'TENANT_ADMIN') return '/admin/integrations';
  if (role === 'CREDIT_RISK') return '/admin/products';
  return role === 'COLLECTIONS' ? '/collections' : '/cases';
}

/** `/cases` stays active on case detail pages, but not on `/cases/new`; `/booking` not on `/booking/exceptions` (own item). */
export function isActive(href: string, pathname: string): boolean {
  if (href === '/cases') {
    return pathname === '/cases' || (pathname.startsWith('/cases/') && !isActive('/cases/new', pathname));
  }
  if (href === '/booking') return pathname === '/booking';
  // The queue and a loan's collection view stay on Collections; the two lists have their own items.
  if (href === '/collections') return pathname === '/collections' || (pathname.startsWith('/collections/') && !isActive('/collections/restructures', pathname) && !isActive('/collections/write-offs', pathname));
  return pathname === href || pathname.startsWith(`${href}/`);
}

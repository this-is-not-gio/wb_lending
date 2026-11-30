import type { Role } from './types';

export interface NavItem {
  label: string;
  href: string;
  icon: 'cases' | 'new' | 'book' | 'alert' | 'send' | 'collections' | 'committee' | 'restructuring' | 'writeoff' | 'plug' | 'upload' | 'compliance';
  /** Section heading; items without one sit in the unlabelled first section. */
  group?: string;
}

/**
 * Sidebar entries for a role. Pure data so it can be unit tested.
 * Hiding "New application", "Email and file intake", "Credit committee" and the "Closing and booking" group is cosmetic: the API enforces who may do what.
 */
export function navItems(role: Role): NavItem[] {
  if (role === 'COLLECTIONS') return [{ label: 'Collections', href: '/collections', icon: 'collections' }];
  // The tenant administrator reaches no case routes (the API refuses them), so Work queues is not offered.
  if (role === 'TENANT_ADMIN') return [{ label: 'Integrations', href: '/admin/integrations', icon: 'plug', group: 'Configuration' }];
  const items: NavItem[] = [{ label: 'Work queues', href: '/cases', icon: 'cases' }];
  if (role === 'LOAN_OFFICER') {
    items.push({ label: 'New application', href: '/cases/new', icon: 'new' }, { label: 'Email and file intake', href: '/intake', icon: 'upload' });
  }
  // Compliance reads cases and AML escalations; it has no actions (cosmetic: the API enforces read-only).
  if (role === 'COMPLIANCE') items.push({ label: 'AML escalations', href: '/compliance/aml-escalations', icon: 'compliance', group: 'Compliance' });
  if (role === 'APPROVER') items.push({ label: 'Credit committee', href: '/committee', icon: 'committee' });
  // Approvers decide restructure requests (cosmetic: the API enforces the role).
  if (role === 'APPROVER') items.push({ label: 'Restructuring', href: '/restructuring', icon: 'restructuring' });
  // ...and write-off recommendations (cosmetic: the API enforces role, maker-checker and authority).
  if (role === 'APPROVER') items.push({ label: 'Write-offs', href: '/write-offs', icon: 'writeoff' });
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

/** Where a role lands after sign-in. */
export function homeFor(role: Role): string {
  if (role === 'TENANT_ADMIN') return '/admin/integrations';
  return role === 'COLLECTIONS' ? '/collections' : '/cases';
}

/** `/cases` stays active on case detail pages, but not on `/cases/new`; `/booking` not on `/booking/exceptions` (own item). */
export function isActive(href: string, pathname: string): boolean {
  if (href === '/cases') {
    return pathname === '/cases' || (pathname.startsWith('/cases/') && !isActive('/cases/new', pathname));
  }
  if (href === '/booking') return pathname === '/booking';
  return pathname === href || pathname.startsWith(`${href}/`);
}

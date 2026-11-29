import type { Role } from './types';

export interface NavItem {
  label: string;
  href: string;
  icon: 'cases' | 'new';
}

/**
 * Sidebar entries for a role. Pure data so it can be unit tested.
 * Hiding "New application" is cosmetic: the API enforces who may create applications.
 */
export function navItems(role: Role): NavItem[] {
  const items: NavItem[] = [{ label: 'Work queues', href: '/cases', icon: 'cases' }];
  if (role === 'LOAN_OFFICER') items.push({ label: 'New application', href: '/cases/new', icon: 'new' });
  return items;
}

/** `/cases` stays active on case detail pages, but not on `/cases/new` (its own item). */
export function isActive(href: string, pathname: string): boolean {
  if (href === '/cases') {
    return pathname === '/cases' || (pathname.startsWith('/cases/') && !isActive('/cases/new', pathname));
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

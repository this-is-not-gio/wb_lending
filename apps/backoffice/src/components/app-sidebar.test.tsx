// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const signOut = vi.fn(async () => {});
let pathname = '/cases';

vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('@/app/actions', () => ({ signOut: () => signOut() }));

import { SidebarProvider } from '@/components/ui/sidebar';
import { AppSidebar } from './app-sidebar';

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
});

afterEach(() => {
  cleanup();
  signOut.mockClear();
  pathname = '/cases';
});

function renderSidebar(role: 'LOAN_OFFICER' | 'APPROVER' | 'LOAN_OPS' | 'LOAN_OPS_SUPERVISOR' | 'TENANT_ADMIN' | 'COLLECTIONS' | 'COMPLIANCE', extra?: string[] | Record<string, number>) {
  const enabledModules = Array.isArray(extra) ? extra : undefined;
  const badges = extra && !Array.isArray(extra) ? extra : undefined;
  return render(
    <SidebarProvider>
      <AppSidebar name="Paolo Tan" role={role} enabledModules={enabledModules} badges={badges} />
    </SidebarProvider>,
  );
}

describe('AppSidebar', () => {
  it('shows a badge on Email and file intake only when something is waiting there', () => {
    renderSidebar('LOAN_OFFICER', { '/intake': 3 });
    expect(screen.getByLabelText('3 to resolve').textContent).toBe('3');
    cleanup();
    renderSidebar('LOAN_OFFICER', { '/intake': 0 });
    expect(screen.queryByLabelText(/to resolve/)).toBeNull();
  });

  it('shows the logo wordmark, the signed-in name and role', () => {
    renderSidebar('LOAN_OFFICER');
    expect(screen.getByText('Lending Ops')).toBeTruthy();
    expect(screen.getByText('Paolo Tan')).toBeTruthy();
    expect(screen.getByText('Loan Officer')).toBeTruthy();
  });

  it('shows the user avatar with initials', () => {
    renderSidebar('LOAN_OFFICER');
    expect(screen.getByText('PT')).toBeTruthy();
  });

  it('shows an officer Work queues, New application and Email and file intake', () => {
    renderSidebar('LOAN_OFFICER');
    expect(screen.getByRole('link', { name: 'Work queues' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'New application' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Email and file intake' }).getAttribute('href')).toBe('/intake');
  });

  it('shows an approver Work queues but not New application', () => {
    renderSidebar('APPROVER');
    expect(screen.getByRole('link', { name: 'Work queues' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'New application' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Email and file intake' })).toBeNull();
  });

  it('shows an approver Credit committee but not an officer', () => {
    renderSidebar('APPROVER');
    expect(screen.getByRole('link', { name: 'Credit committee' }).getAttribute('href')).toBe('/committee');
    cleanup();
    renderSidebar('LOAN_OFFICER');
    expect(screen.queryByRole('link', { name: 'Credit committee' })).toBeNull();
  });

  it("shows an approver the Restructuring entry (Rina's sidebar) and no one else", () => {
    renderSidebar('APPROVER');
    expect(screen.getByRole('link', { name: 'Restructuring' }).getAttribute('href')).toBe('/restructuring');
    cleanup();
    renderSidebar('LOAN_OFFICER');
    expect(screen.queryByRole('link', { name: 'Restructuring' })).toBeNull();
  });

  it('hides Restructuring and Write-offs from an approver while Collections is off', () => {
    renderSidebar('APPROVER', ['EMAIL_INTAKE']);
    expect(screen.queryByRole('link', { name: 'Restructuring' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Write-offs' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Credit committee' })).toBeTruthy();
    cleanup();
    renderSidebar('APPROVER', ['COLLECTIONS']);
    expect(screen.getByRole('link', { name: 'Restructuring' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Write-offs' })).toBeTruthy();
  });

  it("shows an approver the Write-offs entry (Rina's sidebar) and no one else", () => {
    renderSidebar('APPROVER');
    expect(screen.getByRole('link', { name: 'Write-offs' }).getAttribute('href')).toBe('/write-offs');
    cleanup();
    renderSidebar('LOAN_OFFICER');
    expect(screen.queryByRole('link', { name: 'Write-offs' })).toBeNull();
  });

  it("shows Diane Work queues and a Compliance group with AML escalations, and nothing else", () => {
    renderSidebar('COMPLIANCE');
    expect(screen.getByText('Compliance')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Work queues' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'AML escalations' }).getAttribute('href')).toBe('/compliance/aml-escalations');
    for (const hidden of ['New application', 'Email and file intake', 'Credit committee', 'Integrations']) {
      expect(screen.queryByRole('link', { name: hidden })).toBeNull();
    }
  });

  it('shows no Compliance group to the other roles', () => {
    for (const role of ['LOAN_OFFICER', 'APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR', 'TENANT_ADMIN'] as const) {
      renderSidebar(role);
      expect(screen.queryByRole('link', { name: 'AML escalations' })).toBeNull();
      cleanup();
    }
  });

  it('marks AML escalations active on its page', () => {
    pathname = '/compliance/aml-escalations';
    renderSidebar('COMPLIANCE');
    expect(screen.getByRole('link', { name: 'AML escalations' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Work queues' }).getAttribute('aria-current')).toBeNull();
  });

  it('marks New application (not Work queues) active on /cases/new', () => {
    pathname = '/cases/new';
    renderSidebar('LOAN_OFFICER');
    expect(screen.getByRole('link', { name: 'New application' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Work queues' }).getAttribute('aria-current')).toBeNull();
  });

  it.each(['LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const)('shows %s the Closing and booking group with its three entries', (role) => {
    renderSidebar(role);
    expect(screen.getByText('Closing and booking')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Booking' }).getAttribute('href')).toBe('/booking');
    expect(screen.getByRole('link', { name: 'Booking exceptions' }).getAttribute('href')).toBe('/booking/exceptions');
    expect(screen.getByRole('link', { name: 'Disbursements' }).getAttribute('href')).toBe('/disbursements');
  });

  it.each(['LOAN_OFFICER', 'APPROVER'] as const)('hides the Closing and booking group from %s', (role) => {
    renderSidebar(role);
    expect(screen.queryByText('Closing and booking')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Booking' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Disbursements' })).toBeNull();
  });

  it('marks only Booking exceptions active on /booking/exceptions', () => {
    pathname = '/booking/exceptions';
    renderSidebar('LOAN_OPS');
    expect(screen.getByRole('link', { name: 'Booking exceptions' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Booking' }).getAttribute('aria-current')).toBeNull();
  });

  it('Tenant administrator sees Configuration', () => {
    renderSidebar('TENANT_ADMIN');
    expect(screen.getByText('Configuration')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Integrations' }).getAttribute('href')).toBe('/admin/integrations');
    expect(screen.queryByRole('link', { name: 'Work queues' })).toBeNull();
    expect(screen.getByText('Tenant Administrator')).toBeTruthy();
  });

  it('Four items: Configuration lists Integrations, Tenant settings, Users and roles and Audit log', () => {
    renderSidebar('TENANT_ADMIN');
    expect(screen.getByRole('link', { name: 'Tenant settings' }).getAttribute('href')).toBe('/admin/tenant');
    expect(screen.getByRole('link', { name: 'Users and roles' }).getAttribute('href')).toBe('/admin/users');
    expect(screen.getByRole('link', { name: 'Audit log' }).getAttribute('href')).toBe('/admin/audit');
  });

  it('Active item: on /admin/users Users and roles is active and Integrations is not', () => {
    pathname = '/admin/users';
    renderSidebar('TENANT_ADMIN');
    expect(screen.getByRole('link', { name: 'Users and roles' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Integrations' }).getAttribute('aria-current')).toBeNull();
  });

  it('Collections entry hidden when the module is off', () => {
    renderSidebar('COLLECTIONS', ['EMAIL_INTAKE']);
    expect(screen.queryByRole('link', { name: 'Collections' })).toBeNull();
  });

  it('Intake entry hidden when the module is off; New application still shown', () => {
    renderSidebar('LOAN_OFFICER', ['COLLECTIONS']);
    expect(screen.queryByRole('link', { name: 'Email and file intake' })).toBeNull();
    expect(screen.getByRole('link', { name: 'New application' })).toBeTruthy();
  });

  it('All modules on: both entries are shown', () => {
    renderSidebar('COLLECTIONS', ['COLLECTIONS', 'EMAIL_INTAKE']);
    expect(screen.getByRole('link', { name: 'Collections' }).getAttribute('href')).toBe('/collections');
    cleanup();
    renderSidebar('LOAN_OFFICER', ['COLLECTIONS', 'EMAIL_INTAKE']);
    expect(screen.getByRole('link', { name: 'Email and file intake' })).toBeTruthy();
  });

  it('Integrations is active', () => {
    pathname = '/admin/integrations';
    renderSidebar('TENANT_ADMIN');
    expect(screen.getByRole('link', { name: 'Integrations' }).getAttribute('aria-current')).toBe('page');
  });

  it.each(['LOAN_OFFICER', 'APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const)('%s has no Configuration group', (role) => {
    renderSidebar(role);
    expect(screen.queryByText('Configuration')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Integrations' })).toBeNull();
  });

  it('submits the Switch role form wired to signOut', async () => {
    renderSidebar('LOAN_OFFICER');
    await userEvent.click(screen.getByRole('button', { name: 'Switch role' }));
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
  });
});

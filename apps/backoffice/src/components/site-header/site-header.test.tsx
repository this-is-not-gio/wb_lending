// @vitest-environment jsdom
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

let pathname = '/cases';
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { SidebarProvider, Sidebar } from '@/components/ui/sidebar';
import { SiteHeader } from './site-header';
import { BankIdentity } from './bank-identity';
import { BreadcrumbTail, BreadcrumbTailProvider } from './breadcrumbs';

function setViewport(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  window.matchMedia = ((query: string) => ({
    matches: width < 860 && query.includes('max-width'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
    onchange: null,
  })) as typeof window.matchMedia;
}

function Shell({ children }: { children?: React.ReactNode }) {
  return (
    <SidebarProvider>
      <Sidebar>
        <p>sidebar body</p>
      </Sidebar>
      <BreadcrumbTailProvider>
        <SiteHeader />
        {children}
      </BreadcrumbTailProvider>
    </SidebarProvider>
  );
}

beforeEach(() => {
  pathname = '/cases';
  setViewport(1440);
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

describe('header contents', () => {
  it('Included elements', () => {
    render(<Shell />);
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('button', { name: 'Toggle navigation' })).toBeTruthy();
    expect(within(header).getByRole('navigation', { name: 'breadcrumb' })).toBeTruthy();
    expect(within(header).getByRole('combobox', { name: 'Search' })).toBeTruthy();
    expect(within(header).getByText('Kalinaw Bank')).toBeTruthy();
    // trigger, one search input; nothing else interactive (no breadcrumb link on the list screen)
    expect(within(header).getAllByRole('button')).toHaveLength(1);
    expect(header.querySelectorAll('a[href]')).toHaveLength(0);
  });

  it('Excluded prototype elements', () => {
    render(<Shell />);
    const header = screen.getByRole('banner');
    expect(within(header).queryByText(/prod/i)).toBeNull();
    expect(within(header).queryByText(/run simulation/i)).toBeNull();
    expect(within(header).queryByText(/switch|account|role/i)).toBeNull();
    expect(within(header).queryByRole('button', { name: /notification/i })).toBeNull();
  });

  it('Header is sticky (class check; real scroll confirmed manually in 5.2)', () => {
    render(<Shell />);
    expect(screen.getByRole('banner').className).toContain('sticky');
    expect(screen.getByRole('banner').className).toContain('top-0');
  });

  it('Search placeholder and 360px cap', () => {
    render(<Shell />);
    expect((screen.getByRole('combobox', { name: 'Search' }) as HTMLInputElement).placeholder).toBe(
      'Search applications or references',
    );
    expect(screen.getByRole('banner').className).toContain('minmax(0,360px)');
  });

  it('Hidden on very small screens (class check)', () => {
    render(<Shell />);
    const input = screen.getByRole('combobox', { name: 'Search' });
    const wrapper = input.parentElement!;
    expect(wrapper.className).toContain('hidden');
    expect(wrapper.className).toContain('search:block');
  });
});

describe('breadcrumb', () => {
  it('List screen', () => {
    render(<Shell />);
    const nav = screen.getByRole('navigation', { name: 'breadcrumb' });
    expect(nav.textContent).toBe('Loan Application/All applications');
    const current = within(nav).getByText('All applications');
    expect(current.getAttribute('aria-current')).toBe('page');
  });

  it('Detail screen', () => {
    pathname = '/cases/abc';
    render(
      <Shell>
        <BreadcrumbTail reference="LN-000123" />
      </Shell>,
    );
    const nav = screen.getByRole('navigation', { name: 'breadcrumb' });
    expect(nav.textContent).toBe('Loan Application/All applications/LN-000123');
    expect(within(nav).getByRole('link', { name: 'All applications' }).getAttribute('href')).toBe('/cases');
    expect(within(nav).getByText('LN-000123').getAttribute('aria-current')).toBe('page');
  });

  it('Unknown route', () => {
    pathname = '/somewhere-else';
    render(<Shell />);
    expect(screen.queryByRole('navigation', { name: 'breadcrumb' })).toBeNull();
    expect(screen.getByRole('banner')).toBeTruthy();
  });

  it('Narrow screens (class check)', () => {
    render(<Shell />);
    const nav = screen.getByRole('navigation', { name: 'breadcrumb' });
    expect(nav.className).toContain('hidden');
    expect(nav.className).toContain('nav:block');
  });
});

describe('bank identity', () => {
  it('Initials from name', () => {
    render(<BankIdentity name="Kalinaw Bank" />);
    const badge = screen.getByText('KB');
    expect(badge.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByText('Kalinaw Bank').getAttribute('aria-hidden')).toBeNull();
  });

  it('One-word name', () => {
    render(<BankIdentity name="Kalinaw" />);
    expect(screen.getByText('KA')).toBeTruthy();
  });

  it('Hidden on medium screens (class check)', () => {
    render(<BankIdentity />);
    const el = screen.getByTestId('bank-identity');
    expect(el.className).toContain('hidden');
    expect(el.className).toContain('bank:flex');
  });
});

describe('sidebar trigger', () => {
  const state = () => document.querySelector('[data-slot="sidebar"]')!.getAttribute('data-state');

  it('Collapse and expand on desktop', async () => {
    const user = userEvent.setup();
    render(<Shell />);
    const trigger = screen.getByRole('button', { name: 'Toggle navigation' });
    expect(state()).toBe('expanded');
    await user.click(trigger);
    expect(state()).toBe('collapsed');
    await user.click(trigger);
    expect(state()).toBe('expanded');
  });

  it('Drawer on a narrow screen', async () => {
    setViewport(800);
    const user = userEvent.setup();
    render(<Shell />);
    await user.click(screen.getByRole('button', { name: 'Toggle navigation' }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText('sidebar body')).toBeTruthy();
    expect(document.querySelector('[data-slot="sheet-overlay"]')).toBeTruthy();
  });

  it('Keyboard operation', async () => {
    const user = userEvent.setup();
    render(<Shell />);
    const trigger = screen.getByRole('button', { name: 'Toggle navigation' });
    await user.tab();
    expect(document.activeElement).toBe(trigger);
    expect(trigger.className).toContain('focus-visible:ring-[3px]');
    await user.keyboard('{Enter}');
    expect(state()).toBe('collapsed');
    await user.keyboard(' ');
    expect(state()).toBe('expanded');
  });
});

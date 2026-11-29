// @vitest-environment jsdom
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

import { SidebarProvider } from '@/components/shadcn/sidebar';
import { AppSidebar } from './app-sidebar';

beforeEach(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
  window.matchMedia = ((q: string) => ({
    matches: false,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});

describe('AppSidebar', () => {
  it('Sign out from the sidebar', async () => {
    const signOut = vi.fn();
    render(
      <SidebarProvider>
        <AppSidebar user={{ id: '1', name: 'Paolo Tan', role: 'LOAN_OFFICER' }} signOut={signOut} />
      </SidebarProvider>,
    );
    expect(screen.getByText('Paolo Tan')).toBeTruthy();
    expect(screen.getByText('Loan Officer')).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign out' }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

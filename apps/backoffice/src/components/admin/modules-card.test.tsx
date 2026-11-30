// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantModuleState } from '@/lib/types';

const setModule = vi.fn();
const refresh = vi.fn();
vi.mock('@/app/actions', () => ({ setModule: (k: string, e: boolean) => setModule(k, e) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

import TenantPage from '@/app/admin/tenant/page';
import { ModulesCard } from './modules-card';

const getTenant = vi.fn();
vi.mock('@/lib/api', () => ({ ApiError: class extends Error {}, getTenant: () => getTenant() }));

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const modules = (collections = true, intake = true): TenantModuleState[] => [
  { key: 'COLLECTIONS', label: 'Collections', description: 'Delinquent loans.', enabled: collections, updatedAt: null },
  { key: 'EMAIL_INTAKE', label: 'Email and file intake', description: 'Batch import.', enabled: intake, updatedAt: null },
];

beforeEach(() => {
  setModule.mockReset();
  refresh.mockReset();
});
afterEach(cleanup);

describe('Tenant settings screen', () => {
  it('Cards shown: the tenant card and a Modules card with both switches', async () => {
    getTenant.mockResolvedValue({
      tenant: { name: 'Kalinaw Bank', region: 'Manila (Asia/Manila)', currency: 'PHP', languages: ['en', 'fil'], holidayCalendar: 'PH 2026 BSP calendar' },
      modules: modules(),
    });
    render(await TenantPage());
    expect(screen.getByText('Kalinaw Bank')).toBeTruthy();
    expect(screen.getByText('Manila (Asia/Manila)')).toBeTruthy();
    expect(screen.getByText('English, Filipino')).toBeTruthy();
    expect(screen.getByText('PH 2026 BSP calendar')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Collections' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('switch', { name: 'Email and file intake' }).getAttribute('aria-checked')).toBe('true');
  });

  it('Turn off needs confirmation: nothing is saved until Confirm, and Cancel leaves the switch on', async () => {
    render(<ModulesCard modules={modules()} />);
    await userEvent.click(screen.getByRole('switch', { name: 'Collections' }));
    expect(screen.getByText('Its screens leave the navigation for everyone. Existing records are kept.')).toBeTruthy();
    expect(setModule).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(setModule).not.toHaveBeenCalled();
    expect(screen.getByRole('switch', { name: 'Collections' }).getAttribute('aria-checked')).toBe('true');

    setModule.mockResolvedValue({ ok: true });
    await userEvent.click(screen.getByRole('switch', { name: 'Collections' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(setModule).toHaveBeenCalledWith('COLLECTIONS', false));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('Turn on directly: the API is called at once without a dialog', async () => {
    setModule.mockResolvedValue({ ok: true });
    render(<ModulesCard modules={modules(false, true)} />);
    await userEvent.click(screen.getByRole('switch', { name: 'Collections' }));
    await waitFor(() => expect(setModule).toHaveBeenCalledWith('COLLECTIONS', true));
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
  });

  it('Refused change: the problem detail is shown and the switch stays at the stored state', async () => {
    setModule.mockResolvedValue({ ok: false, problem: { status: 403, title: 'Forbidden', detail: 'Your role is not permitted to perform this action.' } });
    render(<ModulesCard modules={modules()} />);
    await userEvent.click(screen.getByRole('switch', { name: 'Collections' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Your role is not permitted to perform this action.')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Collections' }).getAttribute('aria-checked')).toBe('true');
    expect(refresh).not.toHaveBeenCalled();
  });
});

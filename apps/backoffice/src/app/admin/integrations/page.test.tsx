// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getIntegrations = vi.fn();
const getIntegrationCalls = vi.fn();
const getAdminAudit = vi.fn();

const { MockApiError } = vi.hoisted(() => ({
  MockApiError: class extends Error {
    constructor(public problem: { status: number; title?: string; detail?: string }) {
      super(problem.detail ?? problem.title);
    }
  },
}));

vi.mock('@/lib/api', () => ({
  ApiError: MockApiError,
  getIntegrations: () => getIntegrations(),
  getIntegrationCalls: () => getIntegrationCalls(),
  getAdminAudit: () => getAdminAudit(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/app/actions', () => ({ setAdapterMode: vi.fn() }));

import IntegrationsPage from './page';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

describe('/admin/integrations page', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });
  afterEach(cleanup);

  it('renders the console for the administrator', async () => {
    getIntegrations.mockResolvedValue({ providerModes: [], adapters: [] });
    getIntegrationCalls.mockResolvedValue([]);
    getAdminAudit.mockResolvedValue([]);
    render(await IntegrationsPage());
    expect(screen.getByRole('heading', { name: 'Integrations' })).toBeTruthy();
  });

  it('Not the administrator: a 403 shows an access-denied message and no adapter data', async () => {
    getIntegrations.mockRejectedValue(new MockApiError({ status: 403, title: 'Forbidden' }));
    getIntegrationCalls.mockResolvedValue([]);
    getAdminAudit.mockResolvedValue([]);
    render(await IntegrationsPage());
    expect(screen.getByText('Access denied. Only the tenant administrator can open Configuration.')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Providers' })).toBeNull();
    expect(screen.queryByText('Credit bureau')).toBeNull();
  });

  it('rethrows anything that is not a 403', async () => {
    getIntegrations.mockRejectedValue(new Error('boom'));
    getIntegrationCalls.mockResolvedValue([]);
    getAdminAudit.mockResolvedValue([]);
    await expect(IntegrationsPage()).rejects.toThrow('boom');
  });
});

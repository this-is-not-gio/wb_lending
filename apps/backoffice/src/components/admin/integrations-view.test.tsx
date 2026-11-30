// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
const setAdapterMode = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('@/app/actions', () => ({ setAdapterMode: (...a: unknown[]) => setAdapterMode(...a) }));

import type { IntegrationAdapter, IntegrationCallRow, IntegrationsOverview } from '@/lib/types';
import { IntegrationsView } from './integrations-view';

// Radix selects measure and scroll with APIs jsdom lacks.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

const MODES = ['NORMAL', 'OUTAGE', 'TIMEOUT'] as const;
const adapter = (over: Partial<IntegrationAdapter> & Pick<IntegrationAdapter, 'key' | 'category'>): IntegrationAdapter => ({
  provider: 'Simulated', providerMode: 'SIMULATED', mode: 'NORMAL', status: 'HEALTHY', modesAllowed: [...MODES], normalMode: 'NORMAL',
  fallback: 'Queue and retry (idempotent)', banner: 'Unavailable.', lastCall: null, ...over,
});
const BUREAU = adapter({
  key: 'credit-bureau', category: 'Credit bureau', provider: 'Simulated bureau', fallback: 'Route to manual review',
  banner: 'Credit bureau unavailable. New applications are routed to manual review instead of being declined.',
});
const CORE = adapter({ key: 'core-banking', category: 'Core banking', provider: 'Simulated core' });
const PAYOUT = adapter({ key: 'disbursement', category: 'Disbursement', provider: 'Simulated payout rail' });

const overview = (adapters: IntegrationAdapter[] = [BUREAU, CORE, PAYOUT]): IntegrationsOverview => ({
  providerModes: [
    { mode: 'SIMULATED', available: true },
    { mode: 'SANDBOX', available: false },
    { mode: 'LIVE', available: false },
  ],
  adapters,
});

const call = (id: number, service: string, outcome: IntegrationCallRow['outcome']): IntegrationCallRow => ({
  id, at: '2026-11-30T02:00:00.000Z', service, operation: 'op', outcome, latencyMs: 12, applicationId: null, applicationRef: id === 1 ? 'APP-00001' : null,
});

const view = (o = overview(), calls: IntegrationCallRow[] = [], audit: React.ComponentProps<typeof IntegrationsView>['audit'] = []) =>
  render(<IntegrationsView overview={o} calls={calls} audit={audit} />);

describe('IntegrationsView', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    setAdapterMode.mockResolvedValue({ ok: true });
  });
  afterEach(cleanup);

  it('Providers tab: every provider with a Simulated pill, a status and an If unavailable text', () => {
    view();
    for (const name of ['Credit bureau', 'Core banking', 'Disbursement']) {
      const row = screen.getByRole('row', { name: new RegExp(`^${name}`) });
      expect(within(row).getByText('Simulated')).toBeTruthy();
      expect(within(row).getByText('Healthy')).toBeTruthy();
    }
    expect(screen.getByText('Route to manual review')).toBeTruthy();
    expect(screen.getAllByText('Queue and retry (idempotent)')).toHaveLength(2);
  });

  it('Switching from the screen: calls the action, then shows the banner and the activity row', async () => {
    const { rerender } = view();
    await userEvent.click(screen.getByRole('combobox', { name: 'Credit bureau mode' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Outage' }));
    await waitFor(() => expect(setAdapterMode).toHaveBeenCalledWith('credit-bureau', 'OUTAGE'));
    await waitFor(() => expect(refresh).toHaveBeenCalled());

    // The page re-renders with the new server state after the refresh.
    rerender(
      <IntegrationsView
        overview={overview([{ ...BUREAU, mode: 'OUTAGE', status: 'OUTAGE' }, CORE, PAYOUT])}
        calls={[]}
        audit={[{ id: 1, at: '2026-11-30T02:00:00.000Z', actor: { id: 'u', name: 'Leo Santiago', role: 'TENANT_ADMIN' }, action: 'SIMULATOR_MODE_SET', target: 'credit-bureau', from: 'NORMAL', to: 'OUTAGE' }]}
      />,
    );
    expect(screen.getByText('Credit bureau unavailable. New applications are routed to manual review instead of being declined.')).toBeTruthy();
    expect(screen.getByText(/Leo Santiago set Credit bureau mode NORMAL → OUTAGE/)).toBeTruthy();
  });

  it('AML screening: banner on the screen and an Outage status', () => {
    const AML = adapter({
      key: 'aml-screening', category: 'KYC / AML', provider: 'Simulated screening', fallback: 'Route to manual review',
      banner: 'AML screening unavailable. New applications are routed to manual review and are never auto-approved.',
      mode: 'OUTAGE', status: 'OUTAGE',
    });
    view(overview([BUREAU, AML, CORE, PAYOUT]));
    expect(screen.getByText('AML screening unavailable. New applications are routed to manual review and are never auto-approved.')).toBeTruthy();
    const row = screen.getByRole('row', { name: /^KYC \/ AML/ });
    expect(within(row).getByText('Simulated screening')).toBeTruthy();
  });

  it('No banner when healthy', () => {
    view();
    expect(screen.queryByTestId('outage-banners')).toBeNull();
  });

  it('Restore: calls the action with NORMAL', async () => {
    view(overview([BUREAU, { ...CORE, mode: 'TIMEOUT', status: 'TIMEOUT' }, PAYOUT]));
    await userEvent.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(setAdapterMode).toHaveBeenCalledWith('core-banking', 'NORMAL'));
  });

  it('Sandbox and live disabled', () => {
    view();
    for (const name of ['Sandbox', 'Live']) {
      const b = screen.getByRole('button', { name }) as HTMLButtonElement;
      expect(b.disabled).toBe(true);
      expect(b.title).toBe('Not available in this environment');
    }
    expect(screen.getByText(/Not available in this environment/)).toBeTruthy();
  });

  it('Switch refused: shows the problem detail and keeps the stored mode', async () => {
    setAdapterMode.mockResolvedValue({ ok: false, problem: { status: 403, title: 'Forbidden', detail: 'Your role is not permitted to perform this action.' } });
    view();
    await userEvent.click(screen.getByRole('combobox', { name: 'Disbursement mode' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Timeout' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/not permitted/)).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Disbursement mode' }).textContent).toContain('Normal');
  });

  describe('Call log tab', () => {
    const calls = [call(1, 'credit-bureau', 'OK'), call(2, 'core-banking', 'TIMEOUT'), call(3, 'core-banking', 'OK')];

    it('shows the columns, a danger tone on failures, and an empty message', async () => {
      const { unmount } = view(overview(), calls);
      await userEvent.click(screen.getByRole('tab', { name: /^Call log/ }));
      for (const h of ['Time', 'Service', 'Operation', 'Case', 'Outcome', 'Latency']) expect(screen.getByRole('columnheader', { name: h })).toBeTruthy();
      const outcomes = screen.getAllByTestId('call-outcome');
      expect(outcomes.map((o) => o.textContent)).toEqual(['OK', 'TIMEOUT', 'OK']);
      expect(outcomes[1].className).toContain('text-danger');
      expect(outcomes[0].className).not.toContain('text-danger');
      expect(screen.getByText('APP-00001')).toBeTruthy();
      unmount();

      view(overview(), []);
      await userEvent.click(screen.getByRole('tab', { name: /^Call log/ }));
      expect(screen.getByText('No calls yet.')).toBeTruthy();
    });

    it('Filter by service: only that service is shown', async () => {
      view(overview(), calls);
      await userEvent.click(screen.getByRole('tab', { name: /^Call log/ }));
      await userEvent.click(screen.getByRole('combobox', { name: 'Filter by service' }));
      await userEvent.click(await screen.findByRole('option', { name: 'Core banking' }));
      const rows = screen.getAllByTestId('call-outcome');
      expect(rows).toHaveLength(2);
      expect(screen.queryByText('APP-00001')).toBeNull();
    });
  });
});

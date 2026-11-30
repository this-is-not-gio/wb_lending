// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { DegradedServicesBanner } from './degraded-services-banner';
import type { DegradedService } from '@/lib/types';

const AML: DegradedService = {
  key: 'aml-screening', label: 'KYC / AML', mode: 'OUTAGE',
  banner: 'AML screening unavailable. New applications are routed to manual review and are never auto-approved.',
};
const BUREAU: DegradedService = { key: 'credit-bureau', label: 'Credit bureau', mode: 'TIMEOUT', banner: 'Credit bureau unavailable.' };
const CORE: DegradedService = { key: 'core-banking', label: 'Core banking', mode: 'OUTAGE', banner: 'Core banking unavailable.' };

describe('DegradedServicesBanner', () => {
  afterEach(cleanup);

  it('One outage: a single banner with its message and no arrows', () => {
    render(<DegradedServicesBanner services={[AML]} />);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByText(AML.banner)).toBeTruthy();
    expect(screen.getByText(/Service degraded/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next outage' })).toBeNull();
  });

  it('Several outages: one banner with a count, stepped through with the arrows', async () => {
    render(<DegradedServicesBanner services={[BUREAU, AML, CORE]} />);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByText(/3 services degraded/)).toBeTruthy();
    const message = () => screen.getByTestId('degraded-service-message').textContent;
    const position = () => screen.getByTestId('degraded-service-position').textContent;
    expect(message()).toBe(BUREAU.banner);
    expect(position()).toBe('1 of 3');

    await userEvent.click(screen.getByRole('button', { name: 'Next outage' }));
    expect(message()).toBe(AML.banner);
    expect(screen.getByText(/KYC \/ AML \(Outage\)/)).toBeTruthy();
    expect(position()).toBe('2 of 3');

    await userEvent.click(screen.getByRole('button', { name: 'Previous outage' }));
    await userEvent.click(screen.getByRole('button', { name: 'Previous outage' }));
    expect(message()).toBe(CORE.banner);
    expect(position()).toBe('3 of 3');
  });

  it('All healthy: nothing rendered', () => {
    const { container } = render(<DegradedServicesBanner services={[]} />);
    expect(container.innerHTML).toBe('');
  });
});

// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
const createProduct = vi.fn();
vi.mock('@/app/admin/config-actions', () => ({ createProduct: (...a: unknown[]) => createProduct(...a) }));

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

import { NewProductForm } from './new-product-form';

const ruleSets = [{ version: 4, status: 'PUBLISHED', dtiCapBasisPoints: 4000, minAge: 21, maxAge: 65 }] as never;

async function fill() {
  await userEvent.type(screen.getByLabelText('Code'), 'sl');
  await userEvent.type(screen.getByLabelText('Product name'), 'Salary loan');
  await userEvent.type(screen.getByLabelText('Core-banking product reference'), 'CBS-SL-001');
  await userEvent.type(screen.getByLabelText('Minimum amount (₱)'), '10,000');
  await userEvent.type(screen.getByLabelText('Maximum amount (₱)'), '300000.50');
  await userEvent.type(screen.getByLabelText('Minimum tenor (months)'), '6');
  await userEvent.type(screen.getByLabelText('Maximum tenor (months)'), '24');
  await userEvent.type(screen.getByLabelText('Auto-approval limit (₱)'), '200000');
}

describe('NewProductForm', () => {
  beforeEach(() => {
    push.mockReset();
    createProduct.mockReset();
  });
  afterEach(cleanup);

  it('converts the pesos typed to integer centavos, upper-cases the code and opens the new draft', async () => {
    createProduct.mockResolvedValue({ ok: true, data: { productCode: 'SL' } });
    render(<NewProductForm ruleSets={ruleSets} />);
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }));
    await waitFor(() => expect(createProduct).toHaveBeenCalled());
    const [code, body] = createProduct.mock.calls[0];
    expect(code).toBe('SL');
    expect(body).toMatchObject({
      name: 'Salary loan', coreProductRef: 'CBS-SL-001', minAmountCentavos: 1_000_000, maxAmountCentavos: 30_000_050,
      autoApproveLimitCentavos: 20_000_000, minTenorMonths: 6, maxTenorMonths: 24, declineBelow: 600, approveFrom: 700, ruleSetVersion: 4,
    });
    await waitFor(() => expect(push).toHaveBeenCalledWith('/admin/products/SL'));
  });

  it('an invalid peso value is reported on its field and nothing is sent', async () => {
    render(<NewProductForm ruleSets={ruleSets} />);
    await fill();
    await userEvent.clear(screen.getByLabelText('Minimum amount (₱)'));
    await userEvent.type(screen.getByLabelText('Minimum amount (₱)'), '12.345');
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }));
    expect((await screen.findByTestId('error-pf-min-amount')).textContent).toContain('Minimum amount');
    expect(createProduct).not.toHaveBeenCalled();
  });

  it('shows a duplicate-code refusal next to the code', async () => {
    createProduct.mockResolvedValue({ ok: false, problem: { status: 409, title: 'Conflict', detail: 'Product code PL is already in use.' } });
    render(<NewProductForm ruleSets={ruleSets} />);
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }));
    expect((await screen.findByTestId('error-np-code')).textContent).toContain('already in use');
    expect(push).not.toHaveBeenCalled();
  });
});

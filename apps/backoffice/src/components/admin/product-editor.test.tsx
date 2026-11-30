// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ConfigProductDetail, ProductVersionView } from '@/lib/types';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
const createProductDraft = vi.fn();
const saveProductVersion = vi.fn();
const productVersionAction = vi.fn();
vi.mock('@/app/admin/config-actions', () => ({
  createProductDraft: (...a: unknown[]) => createProductDraft(...a),
  saveProductVersion: (...a: unknown[]) => saveProductVersion(...a),
  productVersionAction: (...a: unknown[]) => productVersionAction(...a),
}));

import { ProductEditor } from './product-editor';

const base: ProductVersionView = {
  id: 'pv6', productCode: 'PL', version: 6, status: 'PUBLISHED', name: 'Personal loan', coreProductRef: 'CBS-PL-001',
  minAmountCentavos: 2_000_000, maxAmountCentavos: 50_000_000, minTenorMonths: 6, maxTenorMonths: 36, autoApproveLimitCentavos: 30_000_000,
  requiredDocuments: [{ type: 'GOVERNMENT_ID', label: 'Government ID' }, { type: 'PAYSLIP', label: 'Payslip (latest month)' }],
  declineBelow: 600, approveFrom: 700, ruleSetVersion: 4, author: { id: 'sys', name: 'Decision engine' }, reviewer: null, reviewNote: null,
  submittedAt: null, publishedAt: '2026-11-01T00:00:00.000Z', createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z',
};
const v7 = (status: ProductVersionView['status']): ProductVersionView => ({
  ...base, id: 'pv7', version: 7, status, publishedAt: null, author: { id: 'leo', name: 'Leo Santiago' }, maxAmountCentavos: 60_000_000,
});
const detail = (draft: ProductVersionView | null): ConfigProductDetail => ({
  code: 'PL', name: 'Personal loan', published: base, draft, versions: draft ? [draft, base] : [base],
});
const ruleSets = [{ version: 4, status: 'PUBLISHED' as const, dtiCapBasisPoints: 4000, minAge: 21, maxAge: 65 }] as never;
const leo = { id: 'leo', role: 'TENANT_ADMIN' };
const celia = { id: 'celia', role: 'CREDIT_RISK' };
const diane = { id: 'diane', role: 'COMPLIANCE' };

describe('ProductEditor', () => {
  beforeEach(() => {
    for (const m of [refresh, createProductDraft, saveProductVersion, productVersionAction]) m.mockReset();
  });
  afterEach(cleanup);

  it("Leo's own submission: the page shows In review v7 and Approve is disabled with the reason", () => {
    render(<ProductEditor detail={detail(v7('IN_REVIEW'))} me={leo} ruleSets={ruleSets} />);
    expect(screen.getByText('In review v7')).toBeTruthy();
    const approve = screen.getByRole('button', { name: 'Approve and publish' }) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    expect(screen.getByTestId('action-reason').textContent).toBe('You submitted this change; a different user must approve it');
    expect((screen.getByRole('button', { name: 'Return' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("Celia can approve Leo's submission", async () => {
    productVersionAction.mockResolvedValue({ ok: true, data: {} });
    render(<ProductEditor detail={detail(v7('IN_REVIEW'))} me={celia} ruleSets={ruleSets} />);
    const approve = screen.getByRole('button', { name: 'Approve and publish' }) as HTMLButtonElement;
    expect(approve.disabled).toBe(false);
    expect(screen.queryByTestId('action-reason')).toBeNull();
    await userEvent.click(approve);
    await waitFor(() => expect(productVersionAction).toHaveBeenCalledWith('pv7', 'approve'));
    expect(refresh).toHaveBeenCalled();
  });

  it('with no draft, a configuration user can create one; compliance sees no actions', async () => {
    createProductDraft.mockResolvedValue({ ok: true, data: {} });
    render(<ProductEditor detail={detail(null)} me={leo} ruleSets={ruleSets} />);
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }));
    await waitFor(() => expect(createProductDraft).toHaveBeenCalledWith('PL'));
    cleanup();
    render(<ProductEditor detail={detail(null)} me={diane} ruleSets={ruleSets} />);
    expect(screen.queryByTestId('action-bar')).toBeNull();
    expect((screen.getByLabelText('Product name') as HTMLInputElement).disabled).toBe(true);
  });

  it('a draft by another user is read-only with the reason', () => {
    render(<ProductEditor detail={detail(v7('DRAFT'))} me={celia} ruleSets={ruleSets} />);
    expect((screen.getByLabelText('Product name') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Submit for review' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('action-reason').textContent).toBe('Only the author can change this draft');
  });

  it('saving sends centavos converted from the pesos typed, and shows a server field error next to the field', async () => {
    saveProductVersion.mockResolvedValue({
      ok: false,
      problem: { status: 422, title: 'Unprocessable Content', detail: 'The product configuration is not valid.', errors: ['autoApproveLimitCentavos (auto-approval limit) must not exceed maxAmountCentavos'] },
    });
    render(<ProductEditor detail={detail(v7('DRAFT'))} me={leo} ruleSets={ruleSets} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Amounts and limits' }));
    const limit = screen.getByLabelText('Auto-approval limit (₱)') as HTMLInputElement;
    await userEvent.clear(limit);
    await userEvent.type(limit, '700,000.50');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saveProductVersion).toHaveBeenCalled());
    const [id, body] = saveProductVersion.mock.calls[0];
    expect(id).toBe('pv7');
    expect(body).toMatchObject({ autoApproveLimitCentavos: 70_000_050, maxAmountCentavos: 60_000_000, minAmountCentavos: 2_000_000 });
    const error = await screen.findByTestId('error-pf-auto-limit');
    expect(error.textContent).toContain('must not exceed maxAmountCentavos');
    // The typed value stays (a refusal never wipes the form).
    expect((screen.getByLabelText('Auto-approval limit (₱)') as HTMLInputElement).value).toBe('700,000.50');
  });

  it('Submit saves unsaved edits first, then submits', async () => {
    saveProductVersion.mockResolvedValue({ ok: true, data: {} });
    productVersionAction.mockResolvedValue({ ok: true, data: {} });
    render(<ProductEditor detail={detail(v7('DRAFT'))} me={leo} ruleSets={ruleSets} />);
    const name = screen.getByLabelText('Product name');
    await userEvent.type(name, ' Plus');
    await userEvent.click(screen.getByRole('button', { name: 'Submit for review' }));
    await waitFor(() => expect(productVersionAction).toHaveBeenCalledWith('pv7', 'submit'));
    expect(saveProductVersion).toHaveBeenCalledTimes(1);
    expect(saveProductVersion.mock.calls[0][1]).toMatchObject({ name: 'Personal loan Plus' });
  });

  it('lists the version history', async () => {
    render(<ProductEditor detail={detail(v7('IN_REVIEW'))} me={leo} ruleSets={ruleSets} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Versions' }));
    expect(screen.getAllByTestId('version-row')).toHaveLength(2);
  });
});

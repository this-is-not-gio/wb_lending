// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RuleSetVersionView } from '@/lib/types';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
const saveRuleSetVersion = vi.fn();
const ruleSetVersionAction = vi.fn();
vi.mock('@/app/admin/config-actions', () => ({
  saveRuleSetVersion: (...a: unknown[]) => saveRuleSetVersion(...a),
  ruleSetVersionAction: (...a: unknown[]) => ruleSetVersionAction(...a),
}));

import { RuleSetEditor } from './rule-set-editor';

const rule = (status: RuleSetVersionView['status'], authorId = 'celia'): RuleSetVersionView => ({
  id: 'rs5', version: 5, status, minAge: 21, maxAge: 65, dtiCapBasisPoints: 4000, incomeMismatchPct: 15, dtiProxyGrade: 'C',
  referrals: { dti: true, mismatch: true, thin: true, limit: true }, author: { id: authorId, name: 'Celia Ortiz' }, reviewer: null, reviewNote: null,
  submittedAt: null, publishedAt: null, createdAt: '2026-11-30T00:00:00.000Z', updatedAt: '2026-11-30T00:00:00.000Z', usedBy: [],
});
const celia = { id: 'celia', role: 'CREDIT_RISK' };
const leo = { id: 'leo', role: 'TENANT_ADMIN' };
const row = (id: string) => document.querySelector(`[data-rule="${id}"]`) as HTMLElement;

describe('RuleSetEditor', () => {
  beforeEach(() => {
    for (const m of [refresh, saveRuleSetVersion, ruleSetVersionAction]) m.mockReset();
  });
  afterEach(cleanup);

  it('knockout rules show as Knockout with a locked toggle; the DTI rule has an editable threshold', () => {
    render(<RuleSetEditor rule={rule('DRAFT')} me={celia} />);
    for (const id of ['age', 'sanctions', 'default']) {
      expect(within(row(id)).getByText('Knockout')).toBeTruthy();
      const toggle = within(row(id)).getByRole('switch') as HTMLButtonElement;
      expect(toggle.disabled).toBe(true);
      expect(toggle.getAttribute('aria-checked')).toBe('true');
      expect(within(row(id)).getByText('Locked')).toBeTruthy();
    }
    expect(within(row('dti')).getByText('Referral')).toBeTruthy();
    expect((within(row('dti')).getByLabelText('DTI cap (basis points)') as HTMLInputElement).disabled).toBe(false);
    expect((within(row('thin')).getByRole('switch') as HTMLButtonElement).disabled).toBe(false);
  });

  it('switching a referral off and saving sends the toggles; the knockouts are never sent as editable', async () => {
    saveRuleSetVersion.mockResolvedValue({ ok: true, data: {} });
    render(<RuleSetEditor rule={rule('DRAFT')} me={celia} />);
    await userEvent.click(within(row('thin')).getByRole('switch'));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saveRuleSetVersion).toHaveBeenCalled());
    expect(saveRuleSetVersion.mock.calls[0][1]).toMatchObject({ referrals: { dti: true, mismatch: true, thin: false, limit: true }, dtiCapBasisPoints: 4000 });
    expect(Object.keys(saveRuleSetVersion.mock.calls[0][1].referrals).sort()).toEqual(['dti', 'limit', 'mismatch', 'thin']);
  });

  it('an age range refused by the server shows next to the rule', async () => {
    saveRuleSetVersion.mockResolvedValue({
      ok: false,
      problem: { status: 422, title: 'Unprocessable Content', detail: 'The rule set is not valid.', errors: ['age range: minAge and maxAge must be whole numbers with 18 <= minAge < maxAge <= 100'] },
    });
    render(<RuleSetEditor rule={rule('DRAFT')} me={celia} />);
    const min = within(row('age')).getByLabelText('Minimum age');
    await userEvent.clear(min);
    await userEvent.type(min, '70');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByTestId('error-age')).textContent).toContain('age range');
  });

  it('a published rule set is read-only with no actions', () => {
    render(<RuleSetEditor rule={rule('PUBLISHED')} me={celia} />);
    expect(screen.queryByTestId('action-bar')).toBeNull();
    expect((within(row('dti')).getByLabelText('DTI cap (basis points)') as HTMLInputElement).disabled).toBe(true);
  });

  it('own-submission approval is disabled with the reason; another user can approve', async () => {
    render(<RuleSetEditor rule={rule('IN_REVIEW')} me={celia} />);
    expect((screen.getByRole('button', { name: 'Approve and publish' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('action-reason').textContent).toBe('You submitted this change; a different user must approve it');
    cleanup();
    ruleSetVersionAction.mockResolvedValue({ ok: true, data: {} });
    render(<RuleSetEditor rule={rule('IN_REVIEW')} me={leo} />);
    await userEvent.click(screen.getByRole('button', { name: 'Approve and publish' }));
    await waitFor(() => expect(ruleSetVersionAction).toHaveBeenCalledWith('rs5', 'approve'));
  });
});

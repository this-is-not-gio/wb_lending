// @vitest-environment jsdom
import * as React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TooltipProvider } from '@/components/ui/tooltip';
import { DecisionRecordSheet } from './decision-record-sheet';
import type { DecisionRecord } from '@/lib/types';

const joel = {
  id: 'DR-J-01', outcome: 'REFER', score: 612, grade: 'C', probabilityOfDefaultBp: 320, dtiBasisPoints: 3100,
  ruleSetVersion: 'v4', scorecardVersion: 'PL-Score 3.2', productConfigVersion: 'v6',
  ruleResults: [{ id: 'thin', type: 'REFERRAL', passed: false, value: 'THIN', threshold: 'FULL file', reasonCode: 'REF_THIN_FILE' }],
  reasons: [{ code: 'REF_THIN_FILE', staff: 'Thin bureau file.', borrower: 'b' }], triggers: ['REF_THIN_FILE'], createdAt: '2026-11-21T01:00:00.000Z',
  inputSnapshot: {
    decisionDate: '2026-11-21', application: { amountCentavos: 20000000, tenorMonths: 36 },
    applicant: { yearsAsCustomer: 3, stableInflow: true, sanctionsMatch: false, declaredMonthlyIncomeCentavos: 8000000 },
    bureau: { status: 'OK', fileType: 'THIN' }, product: { code: 'PL', configVersion: 'v6', autoApproveLimitCentavos: 30000000 },
  },
} as unknown as DecisionRecord;

// The tooltip around the icon button opens on focus after a click; Radix measures it with ResizeObserver, which jsdom lacks.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const wrap =(d: DecisionRecord | null) => render(<TooltipProvider><DecisionRecordSheet decision={d} /></TooltipProvider>);

describe('DecisionRecordSheet', () => {
  it('opens a sheet with the id, outcome, score, grade, versions and input snapshot', async () => {
    wrap(joel);
    await userEvent.click(screen.getByRole('button', { name: 'Decision record' }));
    expect(await screen.findByText('Decision record · DR-J-01')).toBeTruthy();
    const dialog = screen.getByRole('dialog');
    const text = dialog.textContent ?? '';
    for (const expected of ['REFER', '612', 'PL-Score 3.2', 'v4', 'v6', 'REF_THIN_FILE', 'thin', 'fail', 'Immutable']) {
      expect(text).toContain(expected);
    }
    expect(text).toContain('₱200,000.00 [20000000]'); // snapshot money with raw centavos
    expect(text).toContain('fileType');
    expect(text).toContain('THIN');
    expect(text).toContain('3.20% [320 bp]');
  });

  it('is disabled when there is no decision', () => {
    wrap(null);
    const button = screen.getByRole('button', { name: 'Decision record' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });
});

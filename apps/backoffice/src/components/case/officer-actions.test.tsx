// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('@/app/actions', () => ({ recommend: vi.fn(), sendInformationRequest: vi.fn() }));

import { TooltipProvider } from '@/components/ui/tooltip';
import { OfficerActions } from './officer-actions';

const NOTE = 'Goes to credit committee (above ₱1,000,000)';

async function openForm() {
  render(
    <TooltipProvider>
      <OfficerActions applicationId="app-carmen" grade="B" score={700} requested={{ amount: 450_000_000, tenorMonths: 240 }} creditMemo="" />
    </TooltipProvider>,
  );
  await userEvent.click(screen.getByRole('button', { name: /Recommend decision/ }));
}

describe('Recommend form: committee threshold note', () => {
  afterEach(cleanup);

  it('shows the committee note for a counter-offer above ₱1,000,000', async () => {
    await openForm();
    expect(screen.queryByText(NOTE)).toBeNull();
    await userEvent.type(screen.getByLabelText('Amount (₱)'), '4500000');
    expect(screen.getByText(NOTE)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send recommendation to committee' })).toBeTruthy();
  });

  it('no note for a counter-offer at exactly ₱1,000,000', async () => {
    await openForm();
    await userEvent.type(screen.getByLabelText('Amount (₱)'), '1000000');
    expect(screen.queryByText(NOTE)).toBeNull();
    expect(screen.getByRole('button', { name: 'Submit recommendation' })).toBeTruthy();
  });
});

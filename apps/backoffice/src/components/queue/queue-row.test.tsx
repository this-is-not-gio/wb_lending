// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApplicationSummary } from '@/lib/types';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

import { QueueRow } from './queue-row';

const referred: ApplicationSummary = {
  id: 'abc-123',
  reference: 'APP-00007',
  status: 'REFERRED',
  amount: 20000000,
  tenorMonths: 36,
  purpose: 'Small business inventory',
  createdById: 'u',
  createdAt: '2026-12-01T09:00:00.000Z',
  applicant: { id: 'a', fullName: 'Joel Reyes' },
  product: { id: 'p', code: 'PL', name: 'Personal loan' },
  grade: 'C',
  reason: 'Bureau file thin or no bureau hit.',
  owner: 'Loan officers',
  officer: { name: 'Paolo Tan', role: 'LOAN_OFFICER' },
  stageEnteredAt: '2026-12-01T09:00:00.000Z',
  slaDueAt: '2026-12-01T17:00:00.000Z',
  slaMinutesLeft: 300,
  slaState: 'ON_TRACK',
};

const closed: ApplicationSummary = {
  ...referred,
  id: 'def-456',
  status: 'DECLINED',
  grade: null,
  owner: null,
  officer: null,
  slaDueAt: null,
  slaMinutesLeft: null,
  slaState: null,
};

const renderRow = (app: ApplicationSummary) =>
  render(
    <table>
      <tbody>
        <QueueRow app={app} />
      </tbody>
    </table>,
  );

afterEach(() => {
  cleanup();
  push.mockClear();
});

describe('QueueRow', () => {
  it('renders the cells in column order for a referred row', () => {
    renderRow(referred);
    const cells = Array.from(document.querySelectorAll('td')).map((td) => td.textContent ?? '');
    expect(cells).toHaveLength(8);
    expect(cells[0]).toContain('JR'); // initials avatar
    expect(cells[0]).toContain('Joel Reyes');
    expect(cells[0]).toContain('APP-00007');
    expect(cells[1]).toContain('Personal loan');
    expect(cells[1]).toContain('36 mo');
    expect(cells[2]).toContain('200,000');
    expect(cells[3]).toBe('Referred');
    expect(cells[4]).toBe('Bureau file thin or no bureau hit.');
    expect(cells[5]).toBe('C');
    expect(cells[6]).toBe('5h left');
    expect(cells[7]).toContain('Paolo Tan');
    expect(cells[7]).toContain('Loan Officer');
  });

  it('opens the case on click', async () => {
    renderRow(referred);
    await userEvent.click(screen.getByRole('link', { name: /Open APP-00007/ }));
    expect(push).toHaveBeenCalledWith('/cases/abc-123');
  });

  it('opens the case when the focused row gets Enter', async () => {
    renderRow(referred);
    const row = screen.getByRole('link', { name: /Open APP-00007/ });
    expect(row.getAttribute('tabindex')).toBe('0');
    row.focus();
    await userEvent.keyboard('{Enter}');
    expect(push).toHaveBeenCalledWith('/cases/abc-123');
  });

  it('keeps the applicant name a real link to the case', () => {
    renderRow(referred);
    const link = screen.getByRole('link', { name: 'Joel Reyes' });
    expect(link.getAttribute('href')).toBe('/cases/abc-123');
  });

  it('does not push twice when the name link is clicked', async () => {
    renderRow(referred);
    await userEvent.click(screen.getByRole('link', { name: 'Joel Reyes' }));
    expect(push).not.toHaveBeenCalled();
  });

  it('shows a dash for SLA, owner and grade on a closed row', () => {
    renderRow(closed);
    const cells = Array.from(document.querySelectorAll('td')).map((td) => td.textContent ?? '');
    expect(cells[3]).toBe('Declined');
    expect(cells[5]).toBe('—');
    expect(cells[6]).toBe('—');
    expect(cells[7]).toBe('—');
  });

  it('colours the SLA cell by state', () => {
    renderRow({ ...referred, slaState: 'WAY_PAST', slaMinutesLeft: -1200 });
    const sla = document.querySelectorAll('td')[6]!.querySelector('[data-tone]')!;
    expect(sla.textContent).toBe('20h over');
    expect(sla.getAttribute('data-tone')).toBe('critical');
  });
});

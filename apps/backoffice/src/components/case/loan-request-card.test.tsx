// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { LoanRequestCard } from '@/components/case/loan-request-card';

afterEach(cleanup);

describe('LoanRequestCard', () => {
  it('shows the request plain when nothing replaces it', () => {
    render(<LoanRequestCard amount={20_000_000} tenorMonths={36} grade="C" />);
    expect(screen.queryAllByTestId('replaced-value')).toHaveLength(0);
  });

  it('strikes through the replaced amount, tenor and monthly estimate and shows the counter-offer beside them', () => {
    render(<LoanRequestCard amount={20_000_000} tenorMonths={48} grade="C" replacement={{ amount: 12_000_000, tenorMonths: 36 }} />);
    const struck = screen.getAllByTestId('replaced-value');
    expect(struck.map((s) => s.tagName)).toEqual(['S', 'S', 'S']);
    expect(struck[0].textContent).toBe('₱200,000.00');
    expect(struck[1].textContent).toBe('48 months');
    expect(screen.getAllByTestId('replacing-value')[0].textContent).toBe('₱120,000.00');
    expect(screen.getAllByTestId('replacing-value')[1].textContent).toBe('36 months');
  });

  it('strikes only what changed: a smaller amount over the same tenor leaves the tenor plain', () => {
    render(<LoanRequestCard amount={20_000_000} tenorMonths={36} grade="C" replacement={{ amount: 12_000_000, tenorMonths: 36 }} />);
    expect(screen.getAllByTestId('replaced-value').map((s) => s.textContent)).toEqual(['₱200,000.00', expect.stringContaining('₱')]);
    expect(screen.getByText('36 months')).toBeTruthy();
  });

  it('shows nothing struck when the approved terms equal the request', () => {
    render(<LoanRequestCard amount={20_000_000} tenorMonths={36} grade="C" replacement={{ amount: 20_000_000, tenorMonths: 36 }} />);
    expect(screen.queryAllByTestId('replaced-value')).toHaveLength(0);
  });
});

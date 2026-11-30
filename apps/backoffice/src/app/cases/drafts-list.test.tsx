// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { DraftSummary } from '@/lib/types';
import { DraftsList } from './drafts-list';

afterEach(cleanup);

const draft = (over: Partial<DraftSummary> = {}): DraftSummary => ({
  id: 'd1',
  applicant: { id: 'a1', fullName: 'Maria Santos' },
  product: { id: 'p1', code: 'PL', name: 'Personal loan' },
  amount: 15000000,
  tenorMonths: 24,
  purpose: 'Home renovation',
  source: 'Form',
  flags: [],
  intakeBatchId: null,
  createdAt: '2026-11-29T01:00:00Z',
  updatedAt: '2026-11-29T02:00:00Z',
  ...over,
});

describe('drafts list on the cases page', () => {
  it('renders nothing when there are no drafts', () => {
    const { container } = render(<DraftsList drafts={[]} />);
    expect(container.innerHTML).toBe('');
  });

  it('lists each draft with a Resume link to the form', () => {
    render(<DraftsList drafts={[draft(), draft({ id: 'd2', applicant: { id: 'a2', fullName: 'Joel Reyes' }, product: null, amount: null })]} />);
    expect(screen.getByRole('region', { name: 'My drafts' })).toBeTruthy();
    expect(screen.getByText('Maria Santos')).toBeTruthy();
    expect(screen.getByText(/Personal loan/).textContent).toContain('150,000.00');
    expect(screen.getByText(/No product yet/)).toBeTruthy();
    const links = screen.getAllByRole('link', { name: 'Resume' }).map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/cases/new?draft=d1', '/cases/new?draft=d2']);
  });
});

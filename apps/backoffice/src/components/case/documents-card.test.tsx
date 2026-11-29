// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { DocumentsCard } from '@/components/case/documents-card';
import type { DocumentView, InformationRequestSummary } from '@/lib/types';

const doc = (type: string, label: string): DocumentView => ({
  id: `d-${type}`, type, label, fileName: `${type}.pdf`, sizeBytes: 1024, contentType: 'application/pdf',
  uploadedBy: { id: 'u', name: 'Paolo Tan' }, uploadedAt: '2026-11-30T01:00:00.000Z',
});
const suggested = [{ type: 'VALID_ID', label: 'Valid ID' }, { type: 'PAYSLIP', label: 'Payslip' }];
const request = (status: InformationRequestSummary['status']): InformationRequestSummary => ({
  id: 'r1', items: [{ label: 'Proof of income' }], message: null, status, requestedAt: '2026-11-30T01:00:00.000Z', closedAt: null,
});

afterEach(cleanup);

describe('DocumentsCard', () => {
  it('lists the suggested documents that are not on file as missing', () => {
    render(<DocumentsCard documents={[doc('VALID_ID', 'Valid ID')]} suggested={suggested} />);
    const missing = screen.getAllByTestId('missing-document');
    expect(missing).toHaveLength(1);
    expect(within(missing[0]).getByText('Payslip')).toBeTruthy();
    expect(screen.getAllByTestId('case-document')).toHaveLength(1);
  });

  it('shows nothing as missing when every suggested document is on file', () => {
    render(<DocumentsCard documents={[doc('VALID_ID', 'Valid ID'), doc('PAYSLIP', 'Payslip')]} suggested={suggested} />);
    expect(screen.queryAllByTestId('missing-document')).toHaveLength(0);
  });

  it('a missing document changes to Requested while the request is open, then Received once complied', () => {
    const asked = (status: InformationRequestSummary['status']) => ({ ...request(status), items: [{ label: 'Payslip' }] });
    const { rerender } = render(<DocumentsCard documents={[]} suggested={suggested} requests={[asked('OPEN')]} />);
    const payslip = () => screen.getAllByTestId('missing-document').find((el) => el.textContent?.includes('Payslip'))!;
    expect(payslip().getAttribute('data-state')).toBe('requested');
    expect(within(payslip()).getByText('Requested')).toBeTruthy();
    rerender(<DocumentsCard documents={[]} suggested={suggested} requests={[asked('COMPLIED')]} />);
    expect(payslip().getAttribute('data-state')).toBe('received');
    expect(within(payslip()).getByText('Received')).toBeTruthy();
    // The other suggested document was never asked for, and the item is not listed twice.
    const other = screen.getAllByTestId('missing-document').find((el) => el.textContent?.includes('Valid ID'))!;
    expect(other.getAttribute('data-state')).toBe('missing');
    expect(screen.queryAllByTestId('requested-item')).toHaveLength(0);
  });

  it('a complied request that named no missing document checks every missing row', () => {
    const generic = { ...request('COMPLIED'), items: [] };
    render(<DocumentsCard documents={[]} suggested={suggested} requests={[generic]} />);
    for (const row of screen.getAllByTestId('missing-document')) expect(row.getAttribute('data-state')).toBe('received');
  });

  it('shows an open request item as pending', () => {
    render(<DocumentsCard documents={[]} requests={[request('OPEN')]} />);
    expect(within(screen.getByTestId('requested-item')).getByText('Pending')).toBeTruthy();
  });

  it('shows a completed request item as received', () => {
    render(<DocumentsCard documents={[]} requests={[request('COMPLIED')]} />);
    expect(within(screen.getByTestId('requested-item')).getByText('Received')).toBeTruthy();
  });

  it('hides items of a withdrawn request and keeps the empty message', () => {
    render(<DocumentsCard documents={[]} requests={[request('WITHDRAWN')]} />);
    expect(screen.queryAllByTestId('requested-item')).toHaveLength(0);
    expect(screen.getByText('No documents were captured for this case.')).toBeTruthy();
  });
});

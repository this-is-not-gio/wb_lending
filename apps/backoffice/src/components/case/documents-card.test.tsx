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

describe('DocumentsCard states and file buttons', () => {
  it('shows a check for a document on file, a cross when missing and a circle when requested', () => {
    const asked: InformationRequestSummary = { ...request('OPEN'), items: [{ label: 'Payslip' }] };
    render(<DocumentsCard documents={[doc('VALID_ID', 'Valid ID')]} suggested={[...suggested, { type: 'COE', label: 'Certificate of employment' }]} requests={[asked]} />);
    expect(within(screen.getByTestId('case-document')).getByRole('img', { name: 'On file' }).getAttribute('data-icon')).toBe('received');
    const rows = screen.getAllByTestId('missing-document');
    expect(within(rows[0]).getByRole('img', { name: 'Requested' }).getAttribute('data-icon')).toBe('requested');
    expect(within(rows[1]).getByRole('img', { name: 'Missing' }).getAttribute('data-icon')).toBe('missing');
  });

  it('an uploaded document has View (new tab) and Download buttons for its file', () => {
    render(<DocumentsCard documents={[doc('VALID_ID', 'Valid ID')]} />);
    const view = screen.getByRole('link', { name: 'View Valid ID' });
    expect(view.getAttribute('href')).toBe('/api/documents/d-VALID_ID');
    expect(view.getAttribute('target')).toBe('_blank');
    const dl = screen.getByRole('link', { name: 'Download Valid ID' });
    expect(dl.getAttribute('download')).toBe('VALID_ID.pdf');
  });
});

describe('DocumentsCard requested documents', () => {
  it('a received requested document offers View and Download for its uploaded file', () => {
    const complied: InformationRequestSummary = { ...request('COMPLIED'), items: [{ label: 'Proof of income' }] };
    render(<DocumentsCard documents={[doc('OTHER', 'Proof of income')]} requests={[complied]} />);
    const row = screen.getByTestId('requested-item');
    expect(within(row).getByRole('link', { name: 'View Proof of income' })).toBeTruthy();
    expect(within(row).getByRole('link', { name: 'Download Proof of income' })).toBeTruthy();
  });
  it('a still-pending request has no file buttons', () => {
    render(<DocumentsCard documents={[]} requests={[request('OPEN')]} />);
    expect(within(screen.getByTestId('requested-item')).queryByRole('link')).toBeNull();
  });
});

describe('DocumentsCard other documents', () => {
  it('groups files outside the suggested types under Other documents, several allowed', () => {
    render(<DocumentsCard documents={[doc('VALID_ID', 'Valid ID'), doc('OTHER', 'Bank statement'), { ...doc('OTHER', 'Utility bill'), id: 'd-2' }]} suggested={suggested} />);
    expect(screen.getByText('Other documents (2)')).toBeTruthy();
    expect(screen.getAllByTestId('case-document')).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'View Utility bill' })).toBeTruthy();
  });
  it('shows no Other documents heading when every file matches a suggested type', () => {
    render(<DocumentsCard documents={[doc('VALID_ID', 'Valid ID')]} suggested={suggested} />);
    expect(screen.queryByText(/Other documents/)).toBeNull();
  });
});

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

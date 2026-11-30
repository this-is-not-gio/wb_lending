// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DraftSummary, IntakeBatch } from '@/lib/types';

const refresh = vi.fn();
const uploadSpreadsheet = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }), redirect: vi.fn() }));
vi.mock('@/app/intake/actions', () => ({ uploadSpreadsheet: (fd: FormData) => uploadSpreadsheet(fd), createEmailBundle: vi.fn() }));
vi.mock('@/app/actions', () => ({ uploadDocument: vi.fn() }));

const draft = (over: Partial<DraftSummary> = {}): DraftSummary => ({
  id: 'd1',
  applicant: { id: 'a1', fullName: 'Lorenzo Dizon' },
  product: { id: 'p1', code: 'PL', name: 'Personal loan' },
  amount: 12000050,
  tenorMonths: 24,
  purpose: 'Home repair',
  source: 'Partner spreadsheet, row 2',
  flags: ['Missing document: Government ID', 'Missing document: payslip'],
  intakeBatchId: 'b1',
  createdAt: '2026-11-30T01:00:00Z',
  updatedAt: '2026-11-30T01:00:00Z',
  ...over,
});
const batch: IntakeBatch = {
  id: 'b1', kind: 'SPREADSHEET', fileName: 'partner-salary-loans.csv', subject: null, sender: null,
  imported: 4, needsAttention: 1, notImported: 1, rejected: [{ row: 3, reason: 'date of birth missing' }], createdAt: '2026-11-30T01:00:00Z',
};

const state: { drafts: DraftSummary[]; batches: IntakeBatch[] } = { drafts: [], batches: [] };
vi.mock('@/lib/api', () => ({
  getMe: async () => ({ id: 'u1', name: 'Paolo Tan', role: 'LOAN_OFFICER' }),
  listBatches: async () => state.batches,
  listDrafts: async () => state.drafts,
  listApplicants: async () => [],
  listProducts: async () => [],
}));

import IntakePage from './page';
import { UploadSpreadsheet } from '@/components/intake/upload-spreadsheet';

beforeEach(() => {
  refresh.mockReset();
  uploadSpreadsheet.mockReset();
  state.drafts = [];
  state.batches = [];
});
afterEach(cleanup);

describe('Email and file intake screen', () => {
  it('Upload from the screen: posts the CSV, refreshes, and the banner and drafts show', async () => {
    uploadSpreadsheet.mockResolvedValue({ ok: true, value: { ...batch, drafts: [] } });
    render(<UploadSpreadsheet />);
    const file = new File(['full_name\n'], 'partner-salary-loans.csv', { type: 'text/csv' });
    fireEvent.change(screen.getByLabelText('Partner spreadsheet file'), { target: { files: [file] } });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect((uploadSpreadsheet.mock.calls[0][0] as FormData).get('file')).toBeInstanceOf(File);
    expect(await screen.findByRole('button', { name: /Upload partner spreadsheet/ })).toBeTruthy();

    state.batches = [batch];
    state.drafts = [
      draft(),
      draft({ id: 'd2', applicant: { id: 'a2', fullName: 'Celia Bautista' }, amount: null, source: 'Partner spreadsheet, row 4', flags: ['Amount outside product limits (₱20,000–₱500,000)'] }),
      draft({ id: 'd3', applicant: { id: 'a3', fullName: 'Ramil Ocampo' }, source: 'Partner spreadsheet, row 5' }),
      draft({ id: 'd4', applicant: { id: '20000000-0000-4000-8000-000000000001', fullName: 'Maria Santos' }, source: 'Partner spreadsheet, row 6', flags: [] }),
    ];
    const html = renderToStaticMarkup(await IntakePage());
    expect(html).toContain('partner-salary-loans.csv · 4 imported · 1 needs attention · 1 not imported');
    expect(html).toContain('Row 3: date of birth missing');
    expect(html.match(/data-testid="intake-draft-row"/g)).toHaveLength(4);
    expect(html).toContain('Amount outside product limits');
    expect(html).toContain('>Complete<');
    expect(html).toContain('Upload email bundle');
  });

  it('shows the API refusal when the upload is rejected', async () => {
    uploadSpreadsheet.mockResolvedValue({ ok: false, problem: { status: 422, detail: 'The file is missing column(s): amount.' } });
    render(<UploadSpreadsheet />);
    fireEvent.change(screen.getByLabelText('Partner spreadsheet file'), { target: { files: [new File(['x'], 'bad.csv', { type: 'text/csv' })] } });
    expect((await screen.findByRole('alert')).textContent).toContain('missing column(s): amount');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('Review and submit opens the draft', async () => {
    state.drafts = [draft()];
    render(await IntakePage());
    const link = screen.getByRole('link', { name: 'Review and submit' });
    expect(link.getAttribute('href')).toBe('/cases/new?draft=d1');
    expect(screen.getByText('Partner spreadsheet, row 2')).toBeTruthy();
  });

  it('Nothing imported yet', async () => {
    const html = renderToStaticMarkup(await IntakePage());
    expect(html).toContain('No drafts yet. Upload a spreadsheet or email bundle to start.');
    expect(html).not.toContain('role="status"');
  });
});

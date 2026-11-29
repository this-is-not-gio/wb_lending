// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Product } from '@/lib/types';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const uploadDocument = vi.fn();
const createApplication = vi.fn();
vi.mock('../../actions', () => ({
  uploadDocument: (fd: FormData) => uploadDocument(fd),
  createApplication: (p: unknown) => createApplication(p),
}));

import { NewApplicationForm } from './form';

const PL: Product = {
  id: 'p-pl',
  code: 'PL',
  name: 'Personal loan',
  minAmountCentavos: 2000000,
  maxAmountCentavos: 50000000,
  minTenorMonths: 6,
  maxTenorMonths: 36,
  autoApproveLimitCentavos: 30000000,
  configVersion: 'v6',
  requiredDocuments: [
    { type: 'GOVERNMENT_ID', label: 'Government ID' },
    { type: 'PAYSLIP', label: 'Payslip (latest month)' },
  ],
};
// A second product that needs only the ID, to check that changing product drops unneeded uploads.
const ID_ONLY: Product = { ...PL, id: 'p-id', code: 'ID', name: 'ID-only loan', requiredDocuments: [PL.requiredDocuments[0]] };
const PAYSLIP_ONLY: Product = { ...PL, id: 'p-ps', code: 'PS', name: 'Payslip-only loan', requiredDocuments: [PL.requiredDocuments[1]] };

const applicants = [{ id: 'a1', fullName: 'Maria Santos' }];

afterEach(() => {
  cleanup();
  push.mockReset();
  uploadDocument.mockReset();
  createApplication.mockReset();
});

const submit = () => screen.getByRole('button', { name: /^Submit application$|^Submitting…$/ }) as HTMLButtonElement;
const pdf = (name: string) => new File(['%PDF-1.4'], name, { type: 'application/pdf' });
const okUpload = (type: string, id: string, fileName: string) =>
  ({ ok: true, document: { id, type, fileName, sizeBytes: 2048, contentType: 'application/pdf' } });

function setup(products: Product[] = [PL]) {
  const user = userEvent.setup();
  render(<NewApplicationForm applicants={applicants} products={products} />);
  return user;
}

describe('new application page', () => {
  it('lays out Customer and Loan request, then Required documents and Submit, with no consent card', () => {
    setup();
    for (const t of ['Customer', 'Loan request', 'Required documents', 'Submit']) {
      expect(screen.getByText(t, { selector: '[data-slot="card-title"]' })).toBeTruthy();
    }
    expect(screen.queryByText(/consent/i)).toBeNull();
  });

  it('no product selected: hint shown and Submit disabled', () => {
    setup();
    expect(screen.getByText('Choose a product to see the documents it needs.')).toBeTruthy();
    expect(submit().disabled).toBe(true);
  });

  it('selecting PL lists both documents with an upload action', async () => {
    const user = setup();
    await user.selectOptions(screen.getByLabelText('Product'), 'p-pl');
    expect(screen.getByText('Government ID')).toBeTruthy();
    expect(screen.getByText('Payslip (latest month)')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Upload' })).toHaveLength(2);
  });

  it('uploading both enables Submit and the payload carries both document ids', async () => {
    uploadDocument.mockImplementation(async (fd: FormData) => {
      const type = fd.get('type') as string;
      return okUpload(type, `doc-${type}`, (fd.get('file') as File).name);
    });
    createApplication.mockResolvedValue({ ok: true, id: 'app-1' });
    const user = setup();
    await user.selectOptions(screen.getByLabelText('Applicant'), 'a1');
    await user.selectOptions(screen.getByLabelText('Product'), 'p-pl');
    await user.type(screen.getByLabelText('Amount (₱)'), '150000');
    await user.type(screen.getByLabelText('Tenor (months)'), '24');
    await user.type(screen.getByLabelText('Purpose'), 'Home renovation');

    await user.upload(screen.getByLabelText('Government ID file'), pdf('id.pdf'));
    await waitFor(() => expect(screen.getByText(/id\.pdf/)).toBeTruthy());
    expect(submit().disabled).toBe(true);
    await user.upload(screen.getByLabelText('Payslip (latest month) file'), pdf('payslip.pdf'));
    await waitFor(() => expect(submit().disabled).toBe(false));

    await user.click(submit());
    await waitFor(() => expect(createApplication).toHaveBeenCalledTimes(1));
    expect(createApplication.mock.calls[0][0]).toEqual({
      applicantId: 'a1',
      productId: 'p-pl',
      amount: 15000000,
      tenorMonths: 24,
      purpose: 'Home renovation',
      documentIds: ['doc-GOVERNMENT_ID', 'doc-PAYSLIP'],
    });
    await waitFor(() => expect(push).toHaveBeenCalledWith('/cases/app-1'));
  });

  it('a rejected upload shows the backend error on its row and stays not uploaded', async () => {
    uploadDocument.mockResolvedValue({
      ok: false,
      problem: { status: 422, title: 'Unprocessable Content', detail: 'Only PDF, JPG or PNG files are accepted.' },
    });
    const user = setup();
    await user.selectOptions(screen.getByLabelText('Product'), 'p-pl');
    await user.upload(screen.getByLabelText('Payslip (latest month) file'), pdf('payslip.pdf'));
    const row = await screen.findByTestId('doc-row-PAYSLIP');
    await waitFor(() => expect(row.textContent).toContain('Only PDF, JPG or PNG files are accepted.'));
    expect(row.textContent).toContain('Not uploaded');
    expect(submit().disabled).toBe(true);
  });

  it('a 12 MB file is refused in the browser without calling the action', async () => {
    const user = setup();
    await user.selectOptions(screen.getByLabelText('Product'), 'p-pl');
    const big = pdf('big.pdf');
    Object.defineProperty(big, 'size', { value: 12 * 1024 * 1024 });
    await user.upload(screen.getByLabelText('Payslip (latest month) file'), big);
    const row = await screen.findByTestId('doc-row-PAYSLIP');
    await waitFor(() => expect(row.textContent).toContain('10 MB'));
    expect(uploadDocument).not.toHaveBeenCalled();
  });

  it('changing product clears uploads the new product does not need', async () => {
    uploadDocument.mockImplementation(async (fd: FormData) => {
      const type = fd.get('type') as string;
      return okUpload(type, `doc-${type}`, (fd.get('file') as File).name);
    });
    const user = setup([PL, ID_ONLY, PAYSLIP_ONLY]);
    await user.selectOptions(screen.getByLabelText('Product'), 'p-pl');
    await user.upload(screen.getByLabelText('Government ID file'), pdf('id.pdf'));
    await user.upload(screen.getByLabelText('Payslip (latest month) file'), pdf('payslip.pdf'));
    await waitFor(() => expect(submit().disabled).toBe(false));

    await user.selectOptions(screen.getByLabelText('Product'), 'p-ps');
    expect(screen.queryByText('Government ID')).toBeNull();
    expect(screen.getByTestId('doc-row-PAYSLIP').textContent).toContain('payslip.pdf');

    // Back to a product that needs the ID again: the dropped upload is gone.
    await user.selectOptions(screen.getByLabelText('Product'), 'p-id');
    expect(screen.getByTestId('doc-row-GOVERNMENT_ID').textContent).toContain('Not uploaded');
    expect(submit().disabled).toBe(true);
  });
});

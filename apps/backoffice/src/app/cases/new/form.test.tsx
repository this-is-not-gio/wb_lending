// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Product } from '@/lib/types';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const uploadDocument = vi.fn();
const createApplication = vi.fn();
const createApplicant = vi.fn();
const saveDraft = vi.fn();
vi.mock('../../actions', () => ({
  uploadDocument: (fd: FormData) => uploadDocument(fd),
  createApplicant: (p: unknown) => createApplicant(p),
  createApplication: (...a: unknown[]) => createApplication(...a),
  saveDraft: (...a: unknown[]) => saveDraft(...a),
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

const applicants = [
  { id: 'a1', fullName: 'Maria Santos', dateOfBirth: '1992-03-10', employer: 'Lumen Health Systems', declaredMonthlyIncomeCentavos: 8000000, monthlyObligationsCentavos: 500000, yearsAsCustomer: 6 },
];

afterEach(() => {
  cleanup();
  push.mockReset();
  uploadDocument.mockReset();
  createApplication.mockReset();
  createApplicant.mockReset();
  saveDraft.mockReset();
});

const OPTION_NAMES: Record<string, string> = {
  a1: 'Maria Santos', '': 'New customer', 'p-pl': 'Personal loan (PL)', 'p-id': 'ID-only loan (ID)', 'p-ps': 'Payslip-only loan (PS)', 'x1': 'No Amounts',
};
/** Choose an option in a shadcn Select: open the trigger, click the option. */
async function pick(user: ReturnType<typeof userEvent.setup>, label: string, value: string) {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: OPTION_NAMES[value] }));
}
const agree = async (user: ReturnType<typeof userEvent.setup>) => {
  for (const n of ['Credit bureau check', 'Data processing (Data Privacy Act)', 'Terms and conditions v3.2']) {
    await user.click(screen.getByRole('checkbox', { name: n }));
  }
};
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
  it('lays out Customer, Loan request and Documents (optional) on the left, Consent and Submit on the right', () => {
    setup();
    for (const t of ['Customer', 'Loan request', 'Documents (optional)', 'Consent', 'Submit']) {
      expect(screen.getByText(t, { selector: '[data-slot="card-title"]' })).toBeTruthy();
    }
  });

  it('shows the prototype consent card and blocks submitting until all three are ticked', async () => {
    createApplication.mockResolvedValue({ ok: true, id: 'app-1' });
    uploadDocument.mockImplementation(async (fd: FormData) => {
      const type = fd.get('type') as string;
      return okUpload(type, `doc-${type}`, (fd.get('file') as File).name);
    });
    const user = setup();
    expect(screen.getByText('Captured on the customer’s behalf; signed consent form uploaded.')).toBeTruthy();
    await pick(user, 'Existing customer (from core)', 'a1');
    await pick(user, 'Product', 'p-pl');
    await user.type(screen.getByLabelText('Amount (₱)'), '150000');
    await user.type(screen.getByLabelText('Tenor (months)'), '24');
    await user.type(screen.getByLabelText('Purpose'), 'Home renovation');
    await user.upload(screen.getByLabelText('Government ID file'), pdf('id.pdf'));
    await user.upload(screen.getByLabelText('Payslip (latest month) file'), pdf('payslip.pdf'));
    await waitFor(() => expect(submit().disabled).toBe(false));

    await user.click(screen.getByRole('checkbox', { name: 'Credit bureau check' }));
    await user.click(submit());
    expect(await screen.findByText('All three consents are required before submitting.')).toBeTruthy();
    expect(createApplication).not.toHaveBeenCalled();

    await user.click(screen.getByRole('checkbox', { name: 'Data processing (Data Privacy Act)' }));
    await user.click(screen.getByRole('checkbox', { name: 'Terms and conditions v3.2' }));
    expect(screen.queryByText('All three consents are required before submitting.')).toBeNull();
    await user.click(submit());
    await waitFor(() => expect(createApplication).toHaveBeenCalledTimes(1));
    // Long journey (typing, two uploads, three checkboxes): the 5 s default is too tight under parallel load.
  }, 15_000);

  it('no product selected: empty state asks to pick a product first, and Submit is not blocked by documents', () => {
    setup();
    const empty = screen.getByTestId('documents-empty');
    expect(empty.textContent).toMatch(/Pick a loan product first.*documents it suggests/);
    expect(empty.querySelector('svg')).toBeTruthy();
    expect(submit().disabled).toBe(false);
  });

  it('selecting PL lists both documents, each marked optional, with an upload action', async () => {
    const user = setup();
    await pick(user, 'Product', 'p-pl');
    expect(screen.getByText('Government ID')).toBeTruthy();
    expect(screen.getByText('Payslip (latest month)')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Upload' })).toHaveLength(2);
    for (const type of ['GOVERNMENT_ID', 'PAYSLIP']) {
      expect(screen.getByTestId(`doc-row-${type}`).textContent).toContain('Optional');
    }
  });

  it('Submit enabled without documents: submitting with none uploaded sends an empty document list', async () => {
    createApplication.mockResolvedValue({ ok: true, id: 'app-2' });
    const user = setup();
    await pick(user, 'Existing customer (from core)', 'a1');
    await pick(user, 'Product', 'p-pl');
    await user.type(screen.getByLabelText('Amount (₱)'), '150000');
    await user.type(screen.getByLabelText('Tenor (months)'), '24');
    await user.type(screen.getByLabelText('Purpose'), 'Home renovation');
    await agree(user);
    expect(submit().disabled).toBe(false);

    await user.click(submit());
    await waitFor(() => expect(createApplication).toHaveBeenCalledTimes(1));
    expect(createApplication.mock.calls[0][0]).toEqual({
      applicantId: 'a1',
      productId: 'p-pl',
      amount: 15000000,
      tenorMonths: 24,
      purpose: 'Home renovation',
      documentIds: [],
    });
    await waitFor(() => expect(push).toHaveBeenCalledWith('/cases/app-2'));
  });

  it('Only some documents: submitting with just the ID sends that one document id', async () => {
    uploadDocument.mockImplementation(async (fd: FormData) => {
      const type = fd.get('type') as string;
      return okUpload(type, `doc-${type}`, (fd.get('file') as File).name);
    });
    createApplication.mockResolvedValue({ ok: true, id: 'app-3' });
    const user = setup();
    await pick(user, 'Existing customer (from core)', 'a1');
    await pick(user, 'Product', 'p-pl');
    await user.type(screen.getByLabelText('Amount (₱)'), '150000');
    await user.type(screen.getByLabelText('Tenor (months)'), '24');
    await user.type(screen.getByLabelText('Purpose'), 'Home renovation');
    await user.upload(screen.getByLabelText('Government ID file'), pdf('id.pdf'));
    await waitFor(() => expect(screen.getByText(/id\.pdf/)).toBeTruthy());
    await agree(user);
    await user.click(submit());
    await waitFor(() => expect(createApplication).toHaveBeenCalledTimes(1));
    expect(createApplication.mock.calls[0][0]).toMatchObject({ documentIds: ['doc-GOVERNMENT_ID'] });
  });

  it('uploading both keeps Submit enabled and the payload carries both document ids', async () => {
    uploadDocument.mockImplementation(async (fd: FormData) => {
      const type = fd.get('type') as string;
      return okUpload(type, `doc-${type}`, (fd.get('file') as File).name);
    });
    createApplication.mockResolvedValue({ ok: true, id: 'app-1' });
    const user = setup();
    await pick(user, 'Existing customer (from core)', 'a1');
    await pick(user, 'Product', 'p-pl');
    await user.type(screen.getByLabelText('Amount (₱)'), '150000');
    await user.type(screen.getByLabelText('Tenor (months)'), '24');
    await user.type(screen.getByLabelText('Purpose'), 'Home renovation');

    await user.upload(screen.getByLabelText('Government ID file'), pdf('id.pdf'));
    await waitFor(() => expect(screen.getByText(/id\.pdf/)).toBeTruthy());
    expect(submit().disabled).toBe(false);
    await user.upload(screen.getByLabelText('Payslip (latest month) file'), pdf('payslip.pdf'));
    await agree(user);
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
    await pick(user, 'Product', 'p-pl');
    await user.upload(screen.getByLabelText('Payslip (latest month) file'), pdf('payslip.pdf'));
    const row = await screen.findByTestId('doc-row-PAYSLIP');
    await waitFor(() => expect(row.textContent).toContain('Only PDF, JPG or PNG files are accepted.'));
    expect(row.textContent).toContain('Not uploaded');
    expect(submit().disabled).toBe(false);
  });

  it('a 12 MB file is refused in the browser without calling the action', async () => {
    const user = setup();
    await pick(user, 'Product', 'p-pl');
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
    await pick(user, 'Product', 'p-pl');
    await user.upload(screen.getByLabelText('Government ID file'), pdf('id.pdf'));
    await user.upload(screen.getByLabelText('Payslip (latest month) file'), pdf('payslip.pdf'));
    await agree(user);
    await waitFor(() => expect(submit().disabled).toBe(false));

    await pick(user, 'Product', 'p-ps');
    expect(screen.queryByText('Government ID')).toBeNull();
    expect(screen.getByTestId('doc-row-PAYSLIP').textContent).toContain('payslip.pdf');

    // Back to a product that needs the ID again: the dropped upload is gone.
    await pick(user, 'Product', 'p-id');
    expect(screen.getByTestId('doc-row-GOVERNMENT_ID').textContent).toContain('Not uploaded');
    expect(submit().disabled).toBe(false);
  });

  describe('customer card', () => {
    it('does not crash when core sends no usable amounts for a customer', async () => {
      const user = userEvent.setup();
      const bad = [{ id: 'x1', fullName: 'No Amounts', dateOfBirth: '1990-01-01', employer: null, yearsAsCustomer: 1 }] as unknown as typeof applicants;
      render(<NewApplicationForm applicants={bad} products={[PL]} />);
      await pick(user, 'Existing customer (from core)', 'x1');
      expect((screen.getByLabelText('Full name') as HTMLInputElement).value).toBe('No Amounts');
      expect((screen.getByLabelText('Declared monthly income (₱)') as HTMLInputElement).value).toBe('');
    });

    const uploadBoth = async (user: ReturnType<typeof userEvent.setup>) => {
      uploadDocument.mockImplementation(async (fd: FormData) => {
        const type = fd.get('type') as string;
        return okUpload(type, `doc-${type}`, (fd.get('file') as File).name);
      });
      await user.upload(screen.getByLabelText('Government ID file'), pdf('id.pdf'));
      await user.upload(screen.getByLabelText('Payslip (latest month) file'), pdf('payslip.pdf'));
      await agree(user);
      await waitFor(() => expect(submit().disabled).toBe(false));
    };
    const fillLoan = async (user: ReturnType<typeof userEvent.setup>) => {
      await pick(user, 'Product', 'p-pl');
      await user.type(screen.getByLabelText('Amount (₱)'), '150000');
      await user.type(screen.getByLabelText('Tenor (months)'), '24');
      await user.type(screen.getByLabelText('Purpose'), 'Home renovation');
    };
    const fillNewCustomer = async (user: ReturnType<typeof userEvent.setup>, obligations = '0') => {
      await user.type(screen.getByLabelText('Full name'), ' Liza Navarro ');
      await user.type(screen.getByLabelText('Date of birth'), '1992-04-18');
      await user.type(screen.getByLabelText('Employer'), ' Meridian Logistics Inc. ');
      await user.type(screen.getByLabelText('Declared monthly income (₱)'), '85000');
      await user.type(screen.getByLabelText('Monthly obligations (₱)'), obligations);
    };
    const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

    it('defaults to New customer with editable, empty details', () => {
      setup();
      expect(screen.getByRole('combobox', { name: 'Existing customer (from core)' }).textContent).toContain('New customer');
            for (const l of ['Full name', 'Date of birth', 'Declared monthly income (₱)', 'Monthly obligations (₱)']) {
        expect(input(l).value).toBe('');
        expect(input(l).readOnly).toBe(false);
      }
    });

    it('selecting an existing customer prefills their details read-only, and New customer clears them', async () => {
      const user = setup();
      await pick(user, 'Existing customer (from core)', 'a1');
      expect(input('Full name').value).toBe('Maria Santos');
      expect(input('Date of birth').value).toBe('1992-03-10');
      expect(input('Employer').value).toBe('Lumen Health Systems');
      expect(input('Declared monthly income (₱)').value).toBe('80000.00');
      expect(input('Monthly obligations (₱)').value).toBe('5000.00');
      expect(input('Full name').readOnly).toBe(true);
      expect(input('Employer').readOnly).toBe(true);
      expect(screen.getByTestId('core-line').textContent).toContain('Customer for 6 years');

      await pick(user, 'Existing customer (from core)', '');
      expect(input('Full name').value).toBe('');
      expect(input('Employer').value).toBe('');
      expect(input('Employer').readOnly).toBe(false);
      expect(input('Full name').readOnly).toBe(false);
      expect(screen.queryByTestId('core-line')).toBeNull();
    });

    it('an existing customer is not registered again', async () => {
      createApplication.mockResolvedValue({ ok: true, id: 'app-1' });
      const user = setup();
      await pick(user, 'Existing customer (from core)', 'a1');
      await fillLoan(user);
      await uploadBoth(user);
      await user.click(submit());
      await waitFor(() => expect(createApplication).toHaveBeenCalledTimes(1));
      expect(createApplicant).not.toHaveBeenCalled();
      expect(createApplication.mock.calls[0][0].applicantId).toBe('a1');
    });

    it('a new customer must fill in their details before anything is sent', async () => {
      const user = setup();
      await fillLoan(user);
      await uploadBoth(user);
      await user.click(submit());
      expect(await screen.findByText('Enter the customer’s full name')).toBeTruthy();
      expect(screen.getByText('Enter a valid date of birth in the past')).toBeTruthy();
      expect(screen.getByText('Enter the monthly income in pesos (up to 2 decimals)')).toBeTruthy();
      expect(createApplicant).not.toHaveBeenCalled();
      expect(createApplication).not.toHaveBeenCalled();
    });

    it('a new customer is registered in centavos, then the application is created for them', async () => {
      createApplicant.mockResolvedValue({ ok: true, id: 'new-1' });
      createApplication.mockResolvedValue({ ok: true, id: 'app-2' });
      const user = setup();
      await fillNewCustomer(user, '9000.50');
      await fillLoan(user);
      await uploadBoth(user);
      await user.click(submit());
      await waitFor(() => expect(createApplication).toHaveBeenCalledTimes(1));
      expect(createApplicant).toHaveBeenCalledWith({
        fullName: 'Liza Navarro',
        dateOfBirth: '1992-04-18',
        employer: 'Meridian Logistics Inc.',
        declaredMonthlyIncome: 8500000,
        monthlyObligations: 900050,
      });
      expect(createApplication.mock.calls[0][0].applicantId).toBe('new-1');
      await waitFor(() => expect(push).toHaveBeenCalledWith('/cases/app-2'));
    });

    it('has Submit, Save for later and Cancel in the Submit card, in that order', () => {
      setup();
      const card = screen.getByText('Submit', { selector: '[data-slot="card-title"]' }).closest('[data-slot="card"]') as HTMLElement;
      const names = Array.from(card.querySelectorAll('button')).map((b) => b.textContent);
      expect(names).toEqual(['Submit application', 'Save for later', 'Cancel']);
    });

    it('Save for later registers a new customer, saves what is filled in and goes to the cases list', async () => {
      createApplicant.mockResolvedValue({ ok: true, id: 'new-1' });
      saveDraft.mockResolvedValue({ ok: true, id: 'draft-1' });
      const user = setup();
      await fillNewCustomer(user);
      await pick(user, 'Product', 'p-pl');
      await user.type(screen.getByLabelText('Amount (₱)'), '150000');
      await user.click(screen.getByRole('button', { name: 'Save for later' }));
      await waitFor(() => expect(saveDraft).toHaveBeenCalledTimes(1));
      expect(createApplicant).toHaveBeenCalledTimes(1);
      expect(saveDraft.mock.calls[0][0]).toEqual({ applicantId: 'new-1', productId: 'p-pl', amount: 15000000, documentIds: [] });
      expect(saveDraft.mock.calls[0][1]).toBeUndefined();
      expect(createApplication).not.toHaveBeenCalled();
      await waitFor(() => expect(push).toHaveBeenCalledWith('/cases'));
    });

    it('Save for later with an existing customer needs nothing else', async () => {
      saveDraft.mockResolvedValue({ ok: true, id: 'draft-1' });
      const user = setup();
      await pick(user, 'Existing customer (from core)', 'a1');
      await user.click(screen.getByRole('button', { name: 'Save for later' }));
      await waitFor(() => expect(saveDraft).toHaveBeenCalledWith({ applicantId: 'a1', documentIds: [] }, undefined));
      expect(createApplicant).not.toHaveBeenCalled();
    });

    it('Save for later without a customer shows the customer errors and saves nothing', async () => {
      const user = setup();
      await user.click(screen.getByRole('button', { name: 'Save for later' }));
      expect(await screen.findByText('Enter the customer’s full name')).toBeTruthy();
      expect(createApplicant).not.toHaveBeenCalled();
      expect(saveDraft).not.toHaveBeenCalled();
      expect(push).not.toHaveBeenCalled();
    });

    it('a draft reopens with its fields and documents, and Submit sends it from the draft', async () => {
      createApplication.mockResolvedValue({ ok: true, id: 'app-9' });
      const draft = {
        id: 'draft-7',
        applicant: { id: 'a1', fullName: 'Maria Santos' },
        product: { id: 'p-pl', code: 'PL', name: 'Personal loan' },
        amount: 15000000,
        tenorMonths: 24,
        purpose: 'Home renovation',
        source: 'Form',
        flags: [],
        intakeBatchId: null,
        createdAt: '2026-11-29T00:00:00Z',
        updatedAt: '2026-11-29T00:00:00Z',
        documents: [
          { id: 'doc-GOVERNMENT_ID', type: 'GOVERNMENT_ID', label: 'Government ID', fileName: 'id.pdf', sizeBytes: 2048, contentType: 'application/pdf' },
          { id: 'doc-PAYSLIP', type: 'PAYSLIP', label: 'Payslip (latest month)', fileName: 'payslip.pdf', sizeBytes: 2048, contentType: 'application/pdf' },
        ],
      };
      const user = userEvent.setup();
      render(<NewApplicationForm applicants={applicants} products={[PL]} draft={draft} />);
      expect(screen.getByRole('combobox', { name: 'Existing customer (from core)' }).textContent).toContain('Maria Santos');
      expect(screen.getByRole('combobox', { name: 'Product' }).textContent).toContain('Personal loan');
      expect(input('Amount (₱)').value).toBe('150000.00');
      expect(input('Tenor (months)').value).toBe('24');
      expect(input('Purpose').value).toBe('Home renovation');
      expect(screen.getAllByText(/id\.pdf/).length).toBeGreaterThan(0);
      await agree(user);
      await waitFor(() => expect(submit().disabled).toBe(false));
      await user.click(submit());
      await waitFor(() => expect(createApplication).toHaveBeenCalledTimes(1));
      expect(createApplication.mock.calls[0][1]).toBe('draft-7');
      expect(createApplication.mock.calls[0][0]).toMatchObject({ applicantId: 'a1', productId: 'p-pl', amount: 15000000, tenorMonths: 24, documentIds: ['doc-GOVERNMENT_ID', 'doc-PAYSLIP'] });
      await waitFor(() => expect(push).toHaveBeenCalledWith('/cases/app-9'));
    });

    it('a failed submit does not register the same customer twice on retry', async () => {
      createApplicant.mockResolvedValue({ ok: true, id: 'new-1' });
      createApplication
        .mockResolvedValueOnce({ ok: false, problem: { status: 422, title: 'Unprocessable Content', detail: 'Amount is above the limit' } })
        .mockResolvedValueOnce({ ok: true, id: 'app-3' });
      const user = setup();
      await fillNewCustomer(user);
      await fillLoan(user);
      await uploadBoth(user);
      await user.click(submit());
      await screen.findByText(/Amount is above the limit/);
      await user.click(submit());
      await waitFor(() => expect(createApplication).toHaveBeenCalledTimes(2));
      expect(createApplicant).toHaveBeenCalledTimes(1);
      expect(createApplication.mock.calls[1][0].applicantId).toBe('new-1');
    });

    it('shows the API problem when registering the customer fails, and creates no application', async () => {
      createApplicant.mockResolvedValue({ ok: false, problem: { status: 403, title: 'Forbidden', detail: 'Role not allowed' } });
      const user = setup();
      await fillNewCustomer(user);
      await fillLoan(user);
      await uploadBoth(user);
      await user.click(submit());
      expect(await screen.findByText(/Role not allowed/)).toBeTruthy();
      expect(createApplication).not.toHaveBeenCalled();
    });
  });
});

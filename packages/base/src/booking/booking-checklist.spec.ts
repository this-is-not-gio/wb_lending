import { bookingChecklist, BookingChecklistInput, formatPesos } from './booking-checklist';

const REQUIRED = [
  { type: 'GOVERNMENT_ID', label: 'Government ID' },
  { type: 'PAYSLIP', label: 'Payslip (latest month)' },
];

const base = (over: Partial<BookingChecklistInput> = {}): BookingChecklistInput => ({
  status: 'APPROVED',
  approvedTerms: { amount: 15_000_000, tenorMonths: 24, grade: 'A' },
  decision: { ruleSetVersion: 'RS-1', scorecardVersion: 'SC-1' },
  requiredDocuments: REQUIRED,
  documents: [{ type: 'GOVERNMENT_ID' }, { type: 'PAYSLIP' }],
  bookingRequest: null,
  viewerId: 'marco',
  ...over,
});

const item = (r: ReturnType<typeof bookingChecklist>, code: string) => r.items.find((i) => i.code === code)!;

describe('bookingChecklist', () => {
  it('passes every preparer item for a complete case', () => {
    const r = bookingChecklist(base());
    expect(r.readyToPrepare).toBe(true);
    expect(r.items.map((i) => i.code)).toEqual(['APPROVED_TERMS', 'DECISION_RECORD', 'REQUIRED_DOCUMENTS']);
    expect(item(r, 'APPROVED_TERMS').detail).toBe('₱150,000.00 / 24 months · grade A');
    expect(item(r, 'DECISION_RECORD').detail).toBe('Rule set RS-1 · scorecard SC-1');
    expect(item(r, 'REQUIRED_DOCUMENTS').detail).toBe('Government ID, Payslip (latest month)');
  });

  it('fails when approved terms are missing', () => {
    const r = bookingChecklist(base({ approvedTerms: null }));
    expect(item(r, 'APPROVED_TERMS').passed).toBe(false);
    expect(r.readyToPrepare).toBe(false);
  });

  it('fails when the decision record is missing', () => {
    const r = bookingChecklist(base({ decision: null }));
    expect(item(r, 'DECISION_RECORD').passed).toBe(false);
    expect(r.readyToPrepare).toBe(false);
  });

  it('a missing document is shown for information but does not block booking', () => {
    const r = bookingChecklist(base({ documents: [{ type: 'GOVERNMENT_ID' }] }));
    expect(item(r, 'REQUIRED_DOCUMENTS').passed).toBe(true);
    expect(item(r, 'REQUIRED_DOCUMENTS').detail).toBe('Reviewed at approval. Not on file: Payslip (latest month)');
    expect(r.readyToPrepare).toBe(true);
    const none = bookingChecklist(base({ documents: [] }));
    expect(item(none, 'REQUIRED_DOCUMENTS').detail).toBe('Reviewed at approval. Not on file: Government ID, Payslip (latest month)');
    expect(none.readyToPrepare).toBe(true);
  });

  it('passes the documents item when the product requires none', () => {
    const r = bookingChecklist(base({ requiredDocuments: [], documents: [] }));
    expect(item(r, 'REQUIRED_DOCUMENTS').passed).toBe(true);
  });

  it('shows the checker item only while a request is PENDING', () => {
    const none = bookingChecklist(base());
    expect(none.items.some((i) => i.code === 'DIFFERENT_CHECKER')).toBe(false);
    for (const status of ['CONFIRMING', 'COMPLETED', 'REJECTED']) {
      const r = bookingChecklist(base({ bookingRequest: { status, preparedBy: 'marco' } }));
      expect(r.items.some((i) => i.code === 'DIFFERENT_CHECKER')).toBe(false);
    }
  });

  it('fails the checker item for the preparer and passes for another user', () => {
    const req = { status: 'PENDING', preparedBy: 'marco', preparedByName: 'Marco Bautista' };
    const own = bookingChecklist(base({ bookingRequest: req, viewerId: 'marco' }));
    expect(item(own, 'DIFFERENT_CHECKER')).toMatchObject({ passed: false, detail: 'Prepared by Marco Bautista' });
    const other = bookingChecklist(base({ bookingRequest: req, viewerId: 'ella' }));
    expect(item(other, 'DIFFERENT_CHECKER').passed).toBe(true);
  });

  it('does not let the checker item change readyToPrepare', () => {
    const r = bookingChecklist(base({ bookingRequest: { status: 'PENDING', preparedBy: 'marco' }, viewerId: 'marco' }));
    expect(r.readyToPrepare).toBe(true);
  });
});

describe('formatPesos', () => {
  it('formats integer centavos', () => {
    expect(formatPesos(15_000_000)).toBe('₱150,000.00');
    expect(formatPesos(5)).toBe('₱0.05');
    expect(formatPesos(123_456_789)).toBe('₱1,234,567.89');
  });
});

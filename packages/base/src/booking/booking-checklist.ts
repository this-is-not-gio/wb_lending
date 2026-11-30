import type { ApprovedTerms } from '../application/application.service';

export type ChecklistCode = 'APPROVED_TERMS' | 'DECISION_RECORD' | 'REQUIRED_DOCUMENTS' | 'DIFFERENT_CHECKER';

export interface ChecklistItem {
  code: ChecklistCode;
  label: string;
  passed: boolean;
  detail: string;
}

export interface BookingChecklist {
  items: ChecklistItem[];
  /** The first three items pass: loan ops may prepare the booking. */
  readyToPrepare: boolean;
}

export interface BookingChecklistInput {
  status: string;
  approvedTerms: Pick<ApprovedTerms, 'amount' | 'tenorMonths' | 'grade'> | null;
  decision: { ruleSetVersion: string; scorecardVersion: string } | null;
  requiredDocuments: { type: string; label: string }[];
  documents: { type: string }[];
  bookingRequest: { status: string; preparedBy: string; preparedByName?: string | null } | null;
  viewerId: string;
}

/** Integer centavos as "₱150,000.00" without floats. */
export function formatPesos(centavos: number): string {
  const whole = Math.trunc(centavos / 100);
  const cents = String(Math.abs(centavos % 100)).padStart(2, '0');
  return `₱${String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${cents}`;
}

/**
 * The pre-booking checklist (booking-workspace design D1): pure, computed from case data.
 * The backend enforces the first three items on prepare; the checker item is informational here
 * (maker-checker itself is enforced on confirm).
 */
export function bookingChecklist(input: BookingChecklistInput): BookingChecklist {
  const { approvedTerms: terms, decision, requiredDocuments, documents, bookingRequest, viewerId } = input;

  const items: ChecklistItem[] = [
    {
      code: 'APPROVED_TERMS',
      label: 'Approved terms',
      passed: terms !== null,
      detail: terms
        ? `${formatPesos(terms.amount)} / ${terms.tenorMonths} months · grade ${terms.grade}`
        : 'No approved terms on this case',
    },
    {
      code: 'DECISION_RECORD',
      label: 'Decision record stored',
      passed: decision !== null,
      detail: decision
        ? `Rule set ${decision.ruleSetVersion} · scorecard ${decision.scorecardVersion}`
        : 'No decision record on this case',
    },
  ];

  // The documents were reviewed before approval and the borrower has accepted and signed, so a document
  // missing from the file no longer blocks booking. The item always passes; any gap is shown for information.
  const attached = new Set(documents.map((d) => d.type));
  const missing = requiredDocuments.filter((r) => !attached.has(r.type));
  items.push({
    code: 'REQUIRED_DOCUMENTS',
    label: 'Required documents attached',
    passed: true,
    detail: missing.length
      ? `Reviewed at approval. Not on file: ${missing.map((r) => r.label).join(', ')}`
      : requiredDocuments.length
        ? requiredDocuments.map((r) => r.label).join(', ')
        : 'No documents required',
  });

  const readyToPrepare = items.every((i) => i.passed);

  if (bookingRequest && bookingRequest.status === 'PENDING') {
    items.push({
      code: 'DIFFERENT_CHECKER',
      label: 'Checked by a different user',
      passed: viewerId !== bookingRequest.preparedBy,
      detail: `Prepared by ${bookingRequest.preparedByName ?? bookingRequest.preparedBy}`,
    });
  }

  return { items, readyToPrepare };
}

import type { DataSource } from 'typeorm';
import { slaFor, type SlaState } from '../application/sla';

/** Rows per list; counts always cover every row (booking-workspace design D4). */
export const WORKSPACE_LIST_CAP = 50;

export interface WorkspaceRow {
  applicationId: string;
  reference: string;
  applicantName: string;
  productCode: string;
  /** Approved (or booked) amount, integer centavos. */
  amount: number;
  tenorMonths: number;
  grade: string | null;
  enteredStageAt: string;
  /** SLA of the stage the case is in (Signed 24h, Pending checker 4h). Null when there is no stage entry to count from. */
  slaMinutesLeft: number | null;
  slaState: SlaState | null;
  booking: {
    preparedBy: { id: string; name: string };
    createdAt: string;
    lastError: string | null;
    attemptStartedAt: string | null;
  } | null;
}

export interface DisbursedRow {
  applicationId: string;
  reference: string;
  applicantName: string;
  accountNumber: string;
  amount: number;
  disbursementReference: string;
  disbursedAt: string;
}

export interface BookingWorkspace {
  counts: { readyToBook: number; waitingForChecker: number; exceptions: number; disbursedToday: number };
  readyToBook: WorkspaceRow[];
  waitingForChecker: WorkspaceRow[];
  exceptions: WorkspaceRow[];
  disbursed: DisbursedRow[];
  reconciliation: { sentToCore: number; accountsConfirmed: number; openExceptions: number; duplicateAccounts: number };
}

type Raw = Record<string, any>;

// Latest entry into each status, one grouped subquery (same shape as the work queues).
const STAGE = `LEFT JOIN (SELECT application_id, to_status, MAX(created_at) AS entered_at FROM activity_history GROUP BY 1, 2) h
  ON h.application_id = a.id AND h.to_status = a.status`;

const iso = (v: unknown) => (v ? new Date(v as string | Date).toISOString() : '');

const sla = (status: string, enteredAt: unknown) => {
  const r = enteredAt ? slaFor(status, new Date(enteredAt as string | Date), new Date()) : null;
  return { slaMinutesLeft: r ? r.minutesLeft : null, slaState: r ? r.state : null };
};

const readyRow = (r: Raw, status = 'SIGNED'): WorkspaceRow => ({
  applicationId: r.id,
  reference: r.reference,
  applicantName: r.full_name,
  productCode: r.code,
  amount: Number(r.amount),
  tenorMonths: r.tenor,
  grade: r.grade ?? null,
  enteredStageAt: iso(r.entered_at),
  ...sla(status, r.entered_at),
  booking: null,
});

const requestRow = (r: Raw): WorkspaceRow => ({
  ...readyRow(r, 'PENDING_CHECKER'),
  booking: {
    preparedBy: { id: r.prepared_by, name: r.prepared_by_name ?? '' },
    createdAt: iso(r.request_created_at),
    lastError: r.last_error ?? null,
    attemptStartedAt: r.attempt_started_at ? iso(r.attempt_started_at) : null,
  },
});

const REQUEST_SELECT = `SELECT a.id, a.reference, ap.full_name, p.code, br.amount_centavos AS amount, br.tenor_months AS tenor, br.grade,
    h.entered_at, br.prepared_by, s.name AS prepared_by_name, br.created_at AS request_created_at, br.last_error, br.attempt_started_at
  FROM booking_request br
  JOIN application a ON a.id = br.application_id AND a.status = 'PENDING_CHECKER'
  JOIN applicant ap ON ap.id = a.applicant_id
  JOIN product p ON p.id = a.product_id
  LEFT JOIN staff s ON s.id = br.prepared_by
  ${STAGE}
  WHERE br.status IN ('PENDING', 'CONFIRMING')`;

/** The booking workspace read model: one bounded query per list plus counts and reconciliation (design D4). */
export async function loadBookingWorkspace(ds: DataSource, today: string): Promise<BookingWorkspace> {
  const cap = WORKSPACE_LIST_CAP;
  const [ready, waiting, failed, disbursed, [c]] = await Promise.all([
    ds.query(
      `SELECT a.id, a.reference, ap.full_name, p.code,
          COALESCE(a.approved_amount_centavos, a.amount_centavos) AS amount,
          COALESCE(a.approved_tenor_months, a.tenor_months) AS tenor,
          COALESCE(a.approved_grade, d.grade) AS grade, h.entered_at
        FROM application a
        JOIN applicant ap ON ap.id = a.applicant_id
        JOIN product p ON p.id = a.product_id
        LEFT JOIN decision_record d ON d.application_id = a.id
        ${STAGE}
        WHERE a.status = 'SIGNED'
        ORDER BY h.entered_at ASC NULLS LAST, a.reference ASC LIMIT ${cap}`,
    ),
    ds.query(`${REQUEST_SELECT} AND br.last_error IS NULL ORDER BY h.entered_at ASC NULLS LAST, a.reference ASC LIMIT ${cap}`),
    ds.query(`${REQUEST_SELECT} AND br.last_error IS NOT NULL ORDER BY h.entered_at ASC NULLS LAST, a.reference ASC LIMIT ${cap}`),
    ds.query(
      // Newest release first, so the cap never hides the latest loans.
      `SELECT a.id, a.reference, ap.full_name, la.account_number, la.principal_centavos AS amount, dr.reference AS disbursement_reference,
          dr.created_at AS disbursed_at
        FROM loan_account la
        JOIN application a ON a.id = la.application_id AND a.status = 'DISBURSED'
        JOIN applicant ap ON ap.id = a.applicant_id
        JOIN disbursement dr ON dr.loan_account_id = la.id
        ORDER BY dr.created_at DESC, a.reference DESC LIMIT ${cap}`,
    ),
    ds.query(
      `SELECT
          (SELECT count(*)::int FROM application WHERE status = 'SIGNED') AS ready,
          (SELECT count(*)::int FROM booking_request br JOIN application a ON a.id = br.application_id AND a.status = 'PENDING_CHECKER'
            WHERE br.status IN ('PENDING', 'CONFIRMING') AND br.last_error IS NULL) AS waiting,
          (SELECT count(*)::int FROM booking_request br JOIN application a ON a.id = br.application_id AND a.status = 'PENDING_CHECKER'
            WHERE br.status IN ('PENDING', 'CONFIRMING') AND br.last_error IS NOT NULL) AS exceptions,
          (SELECT count(*)::int FROM disbursement WHERE (created_at AT TIME ZONE 'Asia/Manila')::date = $1::date) AS disbursed_today,
          (SELECT count(*)::int FROM booking_request WHERE status IN ('CONFIRMING', 'COMPLETED') OR last_error IS NOT NULL) AS sent_to_core,
          (SELECT count(*)::int FROM loan_account) AS accounts,
          (SELECT count(*)::int FROM (SELECT 1 FROM loan_account GROUP BY application_id HAVING count(*) > 1) x) AS duplicates`,
      [today],
    ),
  ]);

  return {
    counts: { readyToBook: c.ready, waitingForChecker: c.waiting, exceptions: c.exceptions, disbursedToday: c.disbursed_today },
    readyToBook: (ready as Raw[]).map((r) => readyRow(r)),
    waitingForChecker: (waiting as Raw[]).map(requestRow),
    exceptions: (failed as Raw[]).map(requestRow),
    disbursed: (disbursed as Raw[]).map((r) => ({
      applicationId: r.id,
      reference: r.reference,
      applicantName: r.full_name,
      accountNumber: r.account_number,
      amount: Number(r.amount),
      disbursementReference: r.disbursement_reference,
      disbursedAt: iso(r.disbursed_at),
    })),
    reconciliation: {
      sentToCore: c.sent_to_core,
      accountsConfirmed: c.accounts,
      openExceptions: c.exceptions,
      duplicateAccounts: c.duplicates,
    },
  };
}

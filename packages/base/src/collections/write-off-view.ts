import type { EntityManager } from 'typeorm';
import { ProblemException } from '@wb-lending/core';
import { remaining, RecoveryView, WriteOffStatus, WriteOffView } from './write-off-rules';

interface Row {
  id: string;
  loan_account_id: string;
  account_number: string;
  borrower_name: string;
  reason: string;
  status: WriteOffStatus;
  amount_centavos: string;
  recommended_by_name: string | null;
  recommended_at: Date;
  approved_by_name: string | null;
  approved_at: Date | null;
  rejected_by_name: string | null;
  rejected_reason: string | null;
  rejected_at: Date | null;
}

interface RecoveryRow {
  id: string;
  write_off_request_id: string;
  amount_centavos: string;
  received_on: string;
  note: string | null;
  recorded_by_name: string | null;
  created_at: Date;
}

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

/** Write-off requests with names, recoveries and totals, newest first. Filters are optional and combine with AND. */
export async function loadWriteOffViews(
  m: Pick<EntityManager, 'query'>,
  filter: { id?: string; status?: WriteOffStatus; loanAccountId?: string; limit?: number } = {},
): Promise<WriteOffView[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filter.id) where.push(`w.id = $${params.push(filter.id)}`);
  if (filter.status) where.push(`w.status = $${params.push(filter.status)}`);
  if (filter.loanAccountId) where.push(`w.loan_account_id = $${params.push(filter.loanAccountId)}`);
  const rows: Row[] = await m.query(
    `SELECT w.id, w.loan_account_id, l.account_number, ap.full_name AS borrower_name, w.reason, w.status, w.amount_centavos,
            rs.name AS recommended_by_name, w.recommended_at, aps.name AS approved_by_name, w.approved_at,
            rjs.name AS rejected_by_name, w.rejected_reason, w.rejected_at
       FROM write_off_request w
       JOIN loan_account l ON l.id = w.loan_account_id
       JOIN application a ON a.id = l.application_id
       JOIN applicant ap ON ap.id = a.applicant_id
       LEFT JOIN staff rs ON rs.id = w.recommended_by
       LEFT JOIN staff aps ON aps.id = w.approved_by
       LEFT JOIN staff rjs ON rjs.id = w.rejected_by
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY w.created_at DESC, w.id DESC
      ${filter.limit ? `LIMIT ${Math.trunc(filter.limit)}` : ''}`,
    params,
  );
  if (rows.length === 0) return [];
  const recRows: RecoveryRow[] = await m.query(
    `SELECT r.id, r.write_off_request_id, r.amount_centavos, r.received_on::text AS received_on, r.note,
            s.name AS recorded_by_name, r.created_at
       FROM write_off_recovery r LEFT JOIN staff s ON s.id = r.recorded_by
      WHERE r.write_off_request_id = ANY($1) ORDER BY r.created_at, r.id`,
    [rows.map((r) => r.id)],
  );
  const byRequest = new Map<string, RecoveryView[]>();
  for (const r of recRows) {
    const list = byRequest.get(r.write_off_request_id) ?? [];
    list.push({
      id: r.id, amountCentavos: Number(r.amount_centavos), receivedOn: r.received_on, note: r.note,
      recordedByName: r.recorded_by_name, createdAt: new Date(r.created_at).toISOString(),
    });
    byRequest.set(r.write_off_request_id, list);
  }
  return rows.map((r) => {
    const amount = Number(r.amount_centavos);
    const recoveries = byRequest.get(r.id) ?? [];
    const amounts = recoveries.map((x) => x.amountCentavos);
    return {
      id: r.id,
      loanAccountId: r.loan_account_id,
      accountNumber: r.account_number,
      borrowerName: r.borrower_name,
      reason: r.reason,
      status: r.status,
      amountCentavos: amount,
      recommendedByName: r.recommended_by_name,
      recommendedAt: new Date(r.recommended_at).toISOString(),
      approvedByName: r.approved_by_name,
      approvedAt: iso(r.approved_at),
      rejectedByName: r.rejected_by_name,
      rejectedReason: r.rejected_reason,
      rejectedAt: iso(r.rejected_at),
      recoveries,
      recoveredCentavos: amounts.reduce((s, x) => s + x, 0),
      remainingCentavos: remaining(amount, amounts),
    };
  });
}

/**
 * The one written-off guard (write-off design D5), called by contact, promise and restructure creation:
 * 422 /problems/written-off when the loan has a WRITTEN_OFF request.
 */
export async function assertNotWrittenOff(m: Pick<EntityManager, 'query'>, loanAccountId: string): Promise<void> {
  const rows: unknown[] = await m.query(
    `SELECT 1 FROM write_off_request WHERE loan_account_id = $1 AND status = 'WRITTEN_OFF'`, [loanAccountId],
  );
  if (rows.length > 0) {
    throw new ProblemException(422, '/problems/written-off', 'This loan is written off, so no further collections work can be recorded on it.', {
      reason: 'WRITTEN_OFF', title: 'Loan is written off',
    });
  }
}

/** SQL fragment for queue/summary queries: excludes written-off loans (alias `l` = loan_account). */
export const NOT_WRITTEN_OFF_SQL = `NOT EXISTS (SELECT 1 FROM write_off_request w WHERE w.loan_account_id = l.id AND w.status = 'WRITTEN_OFF')`;

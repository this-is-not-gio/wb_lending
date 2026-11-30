import type { EntityManager } from 'typeorm';
import type { PreviewInstallment, RestructureStatus, RestructureView } from './restructure-rules';

interface Row {
  id: string;
  loan_account_id: string;
  account_number: string;
  borrower_name: string;
  source: RestructureView['source'];
  reason: string;
  status: RestructureStatus;
  tenor_months: number | null;
  holiday: boolean | null;
  outstanding_principal_centavos: string | null;
  preview: PreviewInstallment[] | null;
  proposed_by_name: string | null;
  proposed_at: Date | null;
  approved_by_name: string | null;
  approved_at: Date | null;
  booked_at: Date | null;
  rejected_by_name: string | null;
  rejected_reason: string | null;
  rejected_at: Date | null;
  created_at: Date;
}

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

/** Restructure requests with borrower, account and staff names, newest first. Filters are optional and combine with AND. */
export async function loadRestructureViews(
  m: Pick<EntityManager, 'query'>,
  filter: { id?: string; status?: RestructureStatus; loanAccountId?: string; limit?: number } = {},
): Promise<RestructureView[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filter.id) where.push(`r.id = $${params.push(filter.id)}`);
  if (filter.status) where.push(`r.status = $${params.push(filter.status)}`);
  if (filter.loanAccountId) where.push(`r.loan_account_id = $${params.push(filter.loanAccountId)}`);
  const rows: Row[] = await m.query(
    `SELECT r.id, r.loan_account_id, l.account_number, ap.full_name AS borrower_name, r.source, r.reason, r.status,
            r.tenor_months, r.holiday, r.outstanding_principal_centavos, r.preview,
            ps.name AS proposed_by_name, r.proposed_at, aps.name AS approved_by_name, r.approved_at, r.booked_at,
            rjs.name AS rejected_by_name, r.rejected_reason, r.rejected_at, r.created_at
       FROM restructure_request r
       JOIN loan_account l ON l.id = r.loan_account_id
       JOIN application a ON a.id = l.application_id
       JOIN applicant ap ON ap.id = a.applicant_id
       LEFT JOIN staff ps ON ps.id = r.proposed_by
       LEFT JOIN staff aps ON aps.id = r.approved_by
       LEFT JOIN staff rjs ON rjs.id = r.rejected_by
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY r.created_at DESC, r.id DESC
      ${filter.limit ? `LIMIT ${Math.trunc(filter.limit)}` : ''}`,
    params,
  );
  return rows.map((r) => ({
    id: r.id,
    loanAccountId: r.loan_account_id,
    accountNumber: r.account_number,
    borrowerName: r.borrower_name,
    source: r.source,
    reason: r.reason,
    status: r.status,
    tenorMonths: r.tenor_months,
    holiday: r.holiday,
    outstandingPrincipalCentavos: r.outstanding_principal_centavos === null ? null : Number(r.outstanding_principal_centavos),
    preview: r.preview,
    proposedByName: r.proposed_by_name,
    proposedAt: iso(r.proposed_at),
    approvedByName: r.approved_by_name,
    approvedAt: iso(r.approved_at),
    bookedAt: iso(r.booked_at),
    rejectedByName: r.rejected_by_name,
    rejectedReason: r.rejected_reason,
    rejectedAt: iso(r.rejected_at),
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

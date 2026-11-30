import { EntityManager, In, IsNull } from 'typeorm';
import { InstallmentRow } from './booking.entities';

/**
 * The one way to read a loan's installments for collections, the loan view and the schedule shown on a case. It leaves
 * out installments superseded by a restructure (C4), so DPD, overdue and outstanding are computed only from the live
 * schedule (restructuring D4). Superseded rows stay in the table for history. Never query `installment` directly.
 * Sorted by loan, then installment number.
 */
export async function liveInstallments(m: Pick<EntityManager, 'getRepository'>, loanAccountIds: string[]): Promise<InstallmentRow[]> {
  if (loanAccountIds.length === 0) return [];
  return m.getRepository(InstallmentRow).find({
    where: { loanAccountId: In(loanAccountIds), supersededBy: IsNull() },
    order: { loanAccountId: 'ASC', number: 'ASC' },
  });
}

/** `liveInstallments` for one loan. */
export function liveInstallmentsOf(m: Pick<EntityManager, 'getRepository'>, loanAccountId: string): Promise<InstallmentRow[]> {
  return liveInstallments(m, [loanAccountId]);
}

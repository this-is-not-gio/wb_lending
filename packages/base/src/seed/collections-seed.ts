import { DataSource } from 'typeorm';
import { Applicant } from '../catalog/applicant.entity';
import { Application } from '../application/application.entity';
import { BookingRequest, InstallmentRow, LoanAccount } from '../booking/booking.entities';
import { liveInstallmentsOf } from '../booking/installments';
import { addMonths, buildSchedule, price } from '../booking/schedule/pricing';
import { CollectionActivity } from '../collections/collection-activity.entity';
import { PromiseToPay } from '../collections/promise-to-pay.entity';
import { RestructureRequest } from '../collections/restructure-request.entity';
import { ActivityHistory } from '../application/activity-history.entity';
import { Staff } from '../staff/staff.entity';
import { overdueCentavos } from '../collections/dpd';

/** Fixed ids for the F7 delinquent accounts (synthetic people). */
export const COLLECTIONS_SEED = {
  applicant: {
    teresa: '20000000-0000-4000-8000-000000000101',
    edwin: '20000000-0000-4000-8000-000000000102',
    lorna: '20000000-0000-4000-8000-000000000103',
    arnel: '20000000-0000-4000-8000-000000000104',
  },
} as const;

const peso = (p: number) => p * 100;

/** Borrower, DPD on the seed date, principal and tenor. Teresa is the F7 journey; Arnel is the write-off case. */
export const DELINQUENT = [
  { id: COLLECTIONS_SEED.applicant.teresa, name: 'Teresa Villanueva', dpd: 34, principal: peso(120_000), tenor: 12, account: 'LN-90001' },
  { id: COLLECTIONS_SEED.applicant.edwin, name: 'Edwin Salazar', dpd: 12, principal: peso(60_000), tenor: 12, account: 'LN-90002' },
  { id: COLLECTIONS_SEED.applicant.lorna, name: 'Lorna Medina', dpd: 63, principal: peso(150_000), tenor: 18, account: 'LN-90003' },
  { id: COLLECTIONS_SEED.applicant.arnel, name: 'Arnel Pascual', dpd: 128, principal: peso(200_000), tenor: 24, account: 'LN-90004' },
] as const;

/**
 * Three manual contacts on Edwin Salazar's loan (LN-90002) on `today`, at 09:00, 10:00 and 11:00 Manila. With the
 * automated SMS on the day before, he is exactly at the daily limit on the seed date, so a 4th contact that day
 * shows the limit (collection-contacts D8). Skips if the loan has a manual contact already or does not exist.
 */
export async function seedEdwinContacts(ds: DataSource, today: string, staffId: string): Promise<void> {
  const loan = await ds.getRepository(LoanAccount).findOneBy({ accountNumber: 'LN-90002' });
  if (!loan) return;
  const manual = await ds.getRepository(CollectionActivity).countBy({ loanAccountId: loan.id, automated: false });
  if (manual > 0) return;
  const at = (hourUtc: string) => new Date(`${today}T${hourUtc}:00:00Z`);
  await ds.getRepository(CollectionActivity).insert([
    { loanAccountId: loan.id, channel: 'CALL', outcome: 'NO_ANSWER', summary: 'Call · No answer', automated: false, actorId: staffId, occurredAt: at('01') },
    { loanAccountId: loan.id, channel: 'SMS', outcome: 'SMS_SENT', summary: 'SMS sent', automated: false, actorId: staffId, occurredAt: at('02') },
    { loanAccountId: loan.id, channel: 'CALL', outcome: 'NO_ANSWER', summary: 'Call · No answer', automated: false, actorId: staffId, occurredAt: at('03') },
  ]);
}

function shiftDays(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Inserts the four delinquent booked loans with schedules relative to `today` (Manila YYYY-MM-DD), so each shows
 * its DPD on the seed date (design D5). Installments due before `today − dpd` are fully paid. One automated SMS
 * reminder per loan (LND-CLX-003, nothing is sent). Skips if the accounts already exist.
 */
export async function seedCollections(ds: DataSource, today: string, staffId: string): Promise<void> {
  if ((await ds.getRepository(LoanAccount).countBy({ accountNumber: 'LN-90001' })) > 0) return;
  await ds.transaction(async (m) => {
    for (const d of DELINQUENT) {
      await m.upsert(Applicant, {
        id: d.id, fullName: d.name, dateOfBirth: '1985-06-15', employer: 'Synthetic employer',
        declaredMonthlyIncomeCentavos: peso(45_000), verifiedMonthlyIncomeCentavos: peso(45_000), monthlyObligationsCentavos: peso(5_000),
        yearsAsCustomer: 3, sanctionsMatch: false, existingDefault: false, bureauFile: 'FULL', stableInflow: true, recentMissedPayment: false,
      }, ['id']);

      const pricing = price(d.principal, d.tenor, 'B');
      const firstUnpaid = shiftDays(today, -d.dpd);
      // One paid installment a month before the first unpaid one; dates are anchored on the first unpaid due date.
      const paidCount = 1;
      const schedule = buildSchedule(pricing, firstUnpaid).map((i, idx) => ({ ...i, dueDate: addMonths(firstUnpaid, idx - paidCount) }));
      const firstDue = schedule[0].dueDate;
      const app = await m.save(Application, m.create(Application, {
        applicantId: d.id, productId: '10000000-0000-4000-8000-000000000001', productVersionId: '11000000-0000-4000-8000-000000000006', amountCentavos: d.principal, tenorMonths: d.tenor,
        purpose: 'Personal expenses', status: 'DISBURSED', createdById: staffId,
        approvedAmountCentavos: d.principal, approvedTenorMonths: d.tenor, approvedGrade: 'B',
      }));
      const terms = {
        tenorMonths: d.tenor, grade: 'B', monthlyRateBps: pricing.monthlyRateBps, totalInterestCentavos: pricing.totalInterestCentavos,
        processingFeeCentavos: pricing.processingFeeCentavos, totalRepayableCentavos: pricing.totalRepayableCentavos, firstDueDate: firstDue,
      };
      const br = await m.save(BookingRequest, m.create(BookingRequest, {
        applicationId: app.id, preparedBy: staffId, amountCentavos: d.principal, status: 'COMPLETED', ...terms,
      }));
      const loan = await m.save(LoanAccount, m.create(LoanAccount, {
        applicationId: app.id, bookingRequestId: br.id, accountNumber: d.account, principalCentavos: d.principal, ...terms,
      }));
      await m.insert(InstallmentRow, schedule.map((i, idx) => ({
        loanAccountId: loan.id, number: i.number, dueDate: i.dueDate, principalCentavos: i.principalCentavos,
        interestCentavos: i.interestCentavos, totalCentavos: i.totalCentavos, paidCentavos: idx < paidCount ? i.totalCentavos : 0,
      })));
      await m.insert(CollectionActivity, {
        loanAccountId: loan.id, channel: 'SMS', outcome: 'SMS_SENT', summary: 'SMS reminder sent', automated: true, actorId: null,
        occurredAt: new Date(`${shiftDays(today, -1)}T01:00:00Z`),
      });
    }
  });
}

/**
 * A promise on Lorna Medina's loan (LN-90003) recorded 10 days before `today` at 10:00 Manila, due 3 days before it, for
 * her oldest unpaid installment. Nothing was paid, so on the seed date it is BROKEN and she shows as Escalated
 * (promise-to-pay D9). Skips if the loan does not exist or already has a promise.
 */
export async function seedLornaPromise(ds: DataSource, today: string, staffId: string): Promise<void> {
  const loan = await ds.getRepository(LoanAccount).findOneBy({ accountNumber: 'LN-90003' });
  if (!loan) return;
  if ((await ds.getRepository(PromiseToPay).countBy({ loanAccountId: loan.id })) > 0) return;
  const staff = await ds.getRepository(Staff).findOneByOrFail({ id: staffId });
  const schedule = await liveInstallmentsOf(ds, loan.id);
  const recordedDate = shiftDays(today, -10);
  const oldest = schedule.find((i) => i.paidCentavos < i.totalCentavos);
  if (!oldest) return;
  // 10:00 Manila is 02:00 UTC.
  const recordedAt = new Date(`${recordedDate}T02:00:00Z`);
  await ds.transaction(async (m) => {
    await m.insert(PromiseToPay, {
      loanAccountId: loan.id, amountCentavos: oldest.totalCentavos, payBy: shiftDays(today, -3),
      overdueAtPromiseCentavos: overdueCentavos(schedule, recordedDate), recordedBy: staffId, recordedAt,
    });
    await m.insert(ActivityHistory, {
      applicationId: loan.applicationId, actorId: staffId, actorName: staff.name, actorRole: staff.role,
      action: 'PROMISE_RECORDED', fromStatus: null, toStatus: 'OPEN', createdAt: recordedAt,
    });
  });
}

/**
 * Teresa Villanueva's (LN-90001) open borrower request, the start of the F7 journey (restructuring D10): source BORROWER,
 * status REQUESTED, with its activity-history row. Skips if the loan does not exist or Teresa has any request.
 */
export async function seedTeresaRestructureRequest(ds: DataSource, staffId: string): Promise<void> {
  const loan = await ds.getRepository(LoanAccount).findOneBy({ accountNumber: 'LN-90001' });
  if (!loan) return;
  if ((await ds.getRepository(RestructureRequest).countBy({ loanAccountId: loan.id })) > 0) return;
  const staff = await ds.getRepository(Staff).findOneByOrFail({ id: staffId });
  await ds.transaction(async (m) => {
    await m.insert(RestructureRequest, {
      loanAccountId: loan.id, source: 'BORROWER', reason: 'Reduced working hours; requests longer term', status: 'REQUESTED',
    });
    await m.insert(ActivityHistory, {
      applicationId: loan.applicationId, actorId: staffId, actorName: staff.name, actorRole: staff.role,
      action: 'BORROWER_REQUEST_SIMULATED', fromStatus: null, toStatus: 'REQUESTED',
    });
  });
}

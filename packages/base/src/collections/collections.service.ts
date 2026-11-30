import { Injectable } from '@nestjs/common';
import { AuthUser, ProblemException } from '@wb-lending/core';
import { DataSource, In } from 'typeorm';
import { InstallmentRow, LoanAccount } from '../booking/booking.entities';
import { liveInstallments, liveInstallmentsOf } from '../booking/installments';
import { Application } from '../application/application.entity';
import { Applicant } from '../catalog/applicant.entity';
import { Staff } from '../staff/staff.entity';
import { ActivityHistory } from '../application/activity-history.entity';
import { CollectionActivity, CollectionChannel } from './collection-activity.entity';
import { ContactRules, contactRules, contactSummary } from './contact-rules';
import { BusinessClock } from './business-clock';
import { Bucket, BUCKETS, bucket, dpd, outstandingPrincipalCentavos, overdueCentavos } from './dpd';
import { nextAction } from './strategy';
import { PromiseToPay } from './promise-to-pay.entity';
import { LoanRestructure } from './restructure-rules';
import { loadRestructureViews } from './restructure-view';
import { WriteOffView } from './write-off-rules';
import { assertNotWrittenOff, loadWriteOffViews, NOT_WRITTEN_OFF_SQL } from './write-off-view';
import { PromiseView, QueuePromise, PromiseRefusal, RecordPromiseBody, promiseRules, promiseStatus } from './promise-rules';

export interface LatestActivity {
  occurredAt: string;
  channel: string;
  summary: string;
  automated: boolean;
}

export interface CollectionsQueueRow {
  loanAccountId: string;
  accountNumber: string;
  borrowerName: string;
  dpd: number;
  bucket: Bucket;
  overdueCentavos: number;
  outstandingPrincipalCentavos: number;
  nextAction: string;
  latestActivity: LatestActivity | null;
  promise: QueuePromise | null;
  escalated: boolean;
}

export interface CollectionsSummary {
  businessDate: string;
  buckets: { bucket: Bucket; count: number; overdueCentavos: number }[];
  totalCount: number;
  totalOverdueCentavos: number;
}

export interface CollectionContactView {
  id: string;
  occurredAt: string;
  channel: CollectionChannel;
  outcome: string | null;
  summary: string;
  automated: boolean;
  actorName: string | null;
}

export interface CollectionAccountView {
  loanAccountId: string;
  accountNumber: string;
  borrowerName: string;
  dpd: number;
  bucket: Bucket | null;
  overdueCentavos: number;
  outstandingPrincipalCentavos: number;
  /** Original loan principal. */
  principalCentavos: number;
  /** Masked mobile number. Synthetic: derived from the applicant id because no phone is stored. */
  maskedPhone: string;
  nextAction: string | null;
  installments: { number: number; dueDate: string; totalCentavos: number; paidCentavos: number }[];
  history: CollectionContactView[];
  contactRules: ContactRules;
  promises: PromiseView[];
  /** The loan's latest restructure request, or null. */
  restructure: LoanRestructure | null;
  /** The loan's latest write-off request, or null. */
  writeOff: WriteOffView | null;
}

/** Synthetic masked mobile number (PH format) from an id; the first four and last three digits show. */
function maskedPhone(seed: string): string {
  const d = seed.replace(/[^0-9a-f]/gi, '').split('').map((c) => parseInt(c, 16) % 10).join('').padEnd(9, '0');
  return `09${d.slice(0, 2)} •••• ${d.slice(2, 5)}`;
}

/** Delinquency queue and summary (LND-CLX-001/004). DPD is computed on read from the schedule (design D1). */
@Injectable()
export class CollectionsService {
  constructor(private readonly ds: DataSource, private readonly clock: BusinessClock) {}

  async queue(): Promise<CollectionsQueueRow[]> {
    const businessDate = this.clock.businessDate();
    // Written-off loans leave collections work (write-off design D5).
    const active: { id: string }[] = await this.ds.query(`SELECT l.id FROM loan_account l WHERE ${NOT_WRITTEN_OFF_SQL}`);
    if (active.length === 0) return [];
    const loans = await this.ds.getRepository(LoanAccount).findBy({ id: In(active.map((a) => a.id)) });
    const ids = loans.map((l) => l.id);

    const installments = await liveInstallments(this.ds, ids);
    const byLoan = new Map<string, InstallmentRow[]>();
    for (const i of installments) byLoan.set(i.loanAccountId, [...(byLoan.get(i.loanAccountId) ?? []), i]);

    const names: { loan_id: string; full_name: string }[] = await this.ds.createQueryBuilder()
      .select('l.id', 'loan_id').addSelect('ap.full_name', 'full_name')
      .from(LoanAccount, 'l')
      .innerJoin(Application, 'a', 'a.id = l.application_id')
      .innerJoin(Applicant, 'ap', 'ap.id = a.applicant_id')
      .where('l.id IN (:...ids)', { ids })
      .getRawMany();
    const nameOf = new Map(names.map((n) => [n.loan_id, n.full_name]));

    const latest: CollectionActivity[] = await this.ds.getRepository(CollectionActivity)
      .createQueryBuilder('c')
      .distinctOn(['c.loan_account_id'])
      .where('c.loan_account_id IN (:...ids)', { ids })
      .orderBy('c.loan_account_id')
      .addOrderBy('c.occurred_at', 'DESC')
      .addOrderBy('c.id', 'DESC')
      .getMany();
    const latestOf = new Map(latest.map((c) => [c.loanAccountId, c]));

    const latestPromises: PromiseToPay[] = await this.ds.getRepository(PromiseToPay)
      .createQueryBuilder('p')
      .distinctOn(['p.loan_account_id'])
      .where('p.loan_account_id IN (:...ids)', { ids })
      .orderBy('p.loan_account_id')
      .addOrderBy('p.recorded_at', 'DESC')
      .addOrderBy('p.id', 'DESC')
      .getMany();
    const promiseOf = new Map(latestPromises.map((p) => [p.loanAccountId, p]));

    const rows: CollectionsQueueRow[] = [];
    for (const loan of loans) {
      const schedule = byLoan.get(loan.id) ?? [];
      const days = dpd(schedule, businessDate);
      const b = bucket(days);
      if (!b) continue;
      const act = latestOf.get(loan.id);
      const overdue = overdueCentavos(schedule, businessDate);
      const latestPromise = promiseOf.get(loan.id);
      const promise: QueuePromise | null = latestPromise
        ? { amountCentavos: latestPromise.amountCentavos, payBy: latestPromise.payBy, status: this.statusOf(latestPromise, overdue, businessDate) }
        : null;
      rows.push({
        loanAccountId: loan.id,
        accountNumber: loan.accountNumber,
        borrowerName: nameOf.get(loan.id) ?? '',
        dpd: days,
        bucket: b,
        overdueCentavos: overdue,
        outstandingPrincipalCentavos: outstandingPrincipalCentavos(schedule),
        nextAction: nextAction(b),
        latestActivity: act
          ? { occurredAt: act.occurredAt.toISOString(), channel: act.channel, summary: act.summary, automated: act.automated }
          : null,
        promise,
        escalated: promise?.status === 'BROKEN',
      });
    }
    return rows.sort((a, b) => b.dpd - a.dpd || a.accountNumber.localeCompare(b.accountNumber));
  }

  async summary(): Promise<CollectionsSummary> {
    const rows = await this.queue();
    const buckets = BUCKETS.map((b) => {
      const inBucket = rows.filter((r) => r.bucket === b);
      return { bucket: b, count: inBucket.length, overdueCentavos: inBucket.reduce((s, r) => s + r.overdueCentavos, 0) };
    });
    return {
      businessDate: this.clock.businessDate(),
      buckets,
      totalCount: rows.length,
      totalOverdueCentavos: rows.reduce((s, r) => s + r.overdueCentavos, 0),
    };
  }

  /** Loan collection view (LND-CLX-004). Same DPD rules as the queue; contact rules as of the business clock. */
  async account(id: string): Promise<CollectionAccountView> {
    const loan = await this.ds.getRepository(LoanAccount).findOneBy({ id });
    if (!loan) throw new ProblemException(404, '/problems/not-found', 'Loan account not found');
    const businessDate = this.clock.businessDate();
    const schedule = await liveInstallmentsOf(this.ds, id);
    const days = dpd(schedule, businessDate);
    const b = bucket(days);

    const borrower: { full_name: string; applicant_id: string }[] = await this.ds.createQueryBuilder()
      .select('ap.full_name', 'full_name').addSelect('ap.id', 'applicant_id')
      .from(LoanAccount, 'l')
      .innerJoin(Application, 'a', 'a.id = l.application_id')
      .innerJoin(Applicant, 'ap', 'ap.id = a.applicant_id')
      .where('l.id = :id', { id })
      .getRawMany();

    const history: {
      id: string; occurred_at: Date; channel: CollectionChannel; outcome: string | null; summary: string; automated: boolean; actor_name: string | null;
    }[] = await this.ds.createQueryBuilder()
      .select(['c.id AS id', 'c.occurred_at AS occurred_at', 'c.channel AS channel', 'c.outcome AS outcome', 'c.summary AS summary', 'c.automated AS automated', 's.name AS actor_name'])
      .from(CollectionActivity, 'c')
      .leftJoin(Staff, 's', 's.id = c.actor_id')
      .where('c.loan_account_id = :id', { id })
      .orderBy('c.occurred_at', 'DESC')
      .addOrderBy('c.id', 'DESC')
      .getRawMany();

    const contactsToday = await this.contactsOn(this.ds, id, businessDate);
    const overdueNow = overdueCentavos(schedule, businessDate);
    const promiseRows: {
      id: string; amount: string; pay_by: string; overdue_at_promise: string; recorded_at: Date; recorder_name: string | null;
    }[] = await this.ds.createQueryBuilder()
      .select(['p.id AS id', 'p.amount_centavos AS amount', 'p.pay_by::text AS pay_by', 'p.overdue_at_promise_centavos AS overdue_at_promise', 'p.recorded_at AS recorded_at', 's.name AS recorder_name'])
      .from(PromiseToPay, 'p')
      .leftJoin(Staff, 's', 's.id = p.recorded_by')
      .where('p.loan_account_id = :id', { id })
      .orderBy('p.recorded_at', 'DESC')
      .addOrderBy('p.id', 'DESC')
      .getRawMany();
    const promises: PromiseView[] = promiseRows.map((r) => {
      const amount = Number(r.amount);
      return {
        id: r.id, amountCentavos: amount, payBy: r.pay_by, recordedAt: new Date(r.recorded_at).toISOString(), recordedByName: r.recorder_name,
        status: promiseStatus({ amount, payBy: r.pay_by, overdueAtPromise: Number(r.overdue_at_promise), overdueNow, businessDate }),
      };
    });
    return {
      loanAccountId: loan.id,
      accountNumber: loan.accountNumber,
      borrowerName: borrower[0]?.full_name ?? '',
      dpd: days,
      bucket: b,
      overdueCentavos: overdueCentavos(schedule, businessDate),
      outstandingPrincipalCentavos: outstandingPrincipalCentavos(schedule),
      principalCentavos: loan.principalCentavos,
      maskedPhone: maskedPhone(borrower[0]?.applicant_id ?? id),
      nextAction: b ? nextAction(b) : null,
      installments: schedule.map((i) => ({ number: i.number, dueDate: i.dueDate, totalCentavos: i.totalCentavos, paidCentavos: i.paidCentavos })),
      history: history.map((h) => ({
        id: String(h.id), occurredAt: new Date(h.occurred_at).toISOString(), channel: h.channel, outcome: h.outcome,
        summary: h.summary, automated: h.automated, actorName: h.actor_name,
      })),
      contactRules: contactRules({ now: this.clock.now(), contactsToday, dpd: days }),
      promises,
      restructure: (await loadRestructureViews(this.ds, { loanAccountId: id, limit: 1 }))[0] ?? null,
      writeOff: (await loadWriteOffViews(this.ds, { loanAccountId: id, limit: 1 }))[0] ?? null,
    };
  }

  /**
   * Logs a manual contact (LND-CLX-007, CMP-009). The loan row is locked first so two concurrent contacts cannot
   * both pass the daily limit (design D4). A refused contact is not stored.
   */
  async logContact(
    id: string,
    actorId: string,
    input: { channel: CollectionChannel; outcome: string; note?: string },
  ): Promise<CollectionContactView> {
    return this.ds.transaction(async (m) => {
      const locked: { id: string }[] = await m.query('SELECT id FROM loan_account WHERE id = $1 FOR UPDATE', [id]);
      if (locked.length === 0) throw new ProblemException(404, '/problems/not-found', 'Loan account not found');
      await assertNotWrittenOff(m, id);
      const now = this.clock.now();
      const businessDate = this.clock.businessDate();
      const schedule = await liveInstallmentsOf(m, id);
      const rules = contactRules({ now, contactsToday: await this.contactsOn(m, id, businessDate), dpd: dpd(schedule, businessDate) });
      if (rules.blockedReason === 'NOT_DELINQUENT') {
        throw new ProblemException(422, '/problems/not-delinquent', 'The loan is current, so it cannot be contacted for collection.', { reason: 'NOT_DELINQUENT', title: 'Loan is not delinquent' });
      }
      if (rules.blockedReason === 'CONTACT_HOURS') {
        throw new ProblemException(422, '/problems/contact-hours', 'Contacts are allowed from 8:00 AM to 8:00 PM Manila time.', { reason: 'CONTACT_HOURS', title: 'Outside contact hours' });
      }
      if (rules.blockedReason === 'CONTACT_LIMIT') {
        throw new ProblemException(422, '/problems/contact-limit', `Daily contact limit reached (${rules.contactsToday} of ${rules.dailyLimit}).`, { reason: 'CONTACT_LIMIT', title: 'Daily contact limit reached' });
      }
      const row = await m.save(CollectionActivity, m.create(CollectionActivity, {
        loanAccountId: id, channel: input.channel, outcome: input.outcome,
        summary: contactSummary(input.channel, input.outcome, input.note), automated: false, actorId, occurredAt: now,
      }));
      const actor = await m.getRepository(Staff).findOneBy({ id: actorId });
      return {
        id: String(row.id), occurredAt: row.occurredAt.toISOString(), channel: row.channel, outcome: row.outcome,
        summary: row.summary, automated: false, actorName: actor?.name ?? null,
      };
    });
  }

  /**
   * Records a promise to pay (LND-CLX-004). The loan row is locked first, like logContact, so two concurrent promises
   * cannot both see no OPEN promise (design D3). A refused promise is not stored. Not a contact: contact hours and the
   * daily limit are not consulted.
   */
  async recordPromise(id: string, actor: AuthUser, body: RecordPromiseBody): Promise<PromiseView> {
    return this.ds.transaction(async (m) => {
      const locked: { id: string; application_id: string }[] = await m.query(
        'SELECT id, application_id FROM loan_account WHERE id = $1 FOR UPDATE', [id],
      );
      if (locked.length === 0) throw new ProblemException(404, '/problems/not-found', 'Loan account not found');
      await assertNotWrittenOff(m, id);
      const now = this.clock.now();
      const businessDate = this.clock.businessDate();
      const schedule = await liveInstallmentsOf(m, id);
      const overdue = overdueCentavos(schedule, businessDate);
      const latest = await m.getRepository(PromiseToPay).findOne({ where: { loanAccountId: id }, order: { recordedAt: 'DESC', id: 'DESC' } });
      const refusal = promiseRules({
        dpd: dpd(schedule, businessDate), overdue, amount: body.amountCentavos, payBy: body.payBy, businessDate,
        latestStatus: latest ? this.statusOf(latest, overdue, businessDate) : null,
      });
      if (refusal) throw this.promiseProblem(refusal);
      const row = await m.save(PromiseToPay, m.create(PromiseToPay, {
        loanAccountId: id, amountCentavos: body.amountCentavos, payBy: body.payBy, overdueAtPromiseCentavos: overdue,
        recordedBy: actor.id, recordedAt: now,
      }));
      await m.insert(ActivityHistory, {
        applicationId: locked[0].application_id, actorId: actor.id, actorName: actor.name, actorRole: actor.role,
        action: 'PROMISE_RECORDED', fromStatus: null, toStatus: 'OPEN',
      });
      return {
        id: row.id, amountCentavos: row.amountCentavos, payBy: row.payBy, status: 'OPEN', recordedAt: now.toISOString(),
        recordedByName: actor.name,
      };
    });
  }

  private statusOf(p: PromiseToPay, overdueNow: number, businessDate: string) {
    return promiseStatus({
      amount: p.amountCentavos, payBy: p.payBy, overdueAtPromise: p.overdueAtPromiseCentavos, overdueNow, businessDate,
    });
  }

  private promiseProblem(refusal: PromiseRefusal): ProblemException {
    switch (refusal) {
      case 'NOT_DELINQUENT':
        return new ProblemException(422, '/problems/not-delinquent', 'The loan is current, so a promise to pay cannot be recorded.', { reason: 'NOT_DELINQUENT', title: 'Loan is not delinquent' });
      case 'PROMISE_OPEN':
        return new ProblemException(422, '/problems/promise-open', 'This loan already has an open promise to pay.', { reason: 'PROMISE_OPEN', title: 'Open promise exists' });
      case 'PROMISE_AMOUNT':
        return new ProblemException(422, '/problems/promise-amount', 'The promised amount must be above 0 and no more than the overdue amount.', { reason: 'PROMISE_AMOUNT', title: 'Invalid promise amount' });
      default:
        return new ProblemException(422, '/problems/promise-date', 'The pay-by date must be between today and 14 days from today (Manila).', { reason: 'PROMISE_DATE', title: 'Invalid pay-by date' });
    }
  }

  /** Activities on a loan whose occurred_at falls on `businessDate` in Asia/Manila (automated reminders included). */
  private async contactsOn(m: { query: DataSource['query'] }, loanId: string, businessDate: string): Promise<number> {
    const rows: { n: number }[] = await m.query(
      `SELECT count(*)::int AS n FROM collection_activity WHERE loan_account_id = $1 AND (occurred_at AT TIME ZONE 'Asia/Manila')::date = $2::date`,
      [loanId, businessDate],
    );
    return Number(rows[0].n);
  }
}

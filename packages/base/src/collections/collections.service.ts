import { Injectable } from '@nestjs/common';
import { ProblemException } from '@wb-lending/core';
import { DataSource } from 'typeorm';
import { InstallmentRow, LoanAccount } from '../booking/booking.entities';
import { Application } from '../application/application.entity';
import { Applicant } from '../catalog/applicant.entity';
import { Staff } from '../staff/staff.entity';
import { CollectionActivity, CollectionChannel } from './collection-activity.entity';
import { ContactRules, contactRules, contactSummary } from './contact-rules';
import { BusinessClock } from './business-clock';
import { Bucket, BUCKETS, bucket, dpd, outstandingPrincipalCentavos, overdueCentavos } from './dpd';
import { nextAction } from './strategy';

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
  nextAction: string | null;
  installments: { number: number; dueDate: string; totalCentavos: number; paidCentavos: number }[];
  history: CollectionContactView[];
  contactRules: ContactRules;
}

/** Delinquency queue and summary (LND-CLX-001/004). DPD is computed on read from the schedule (design D1). */
@Injectable()
export class CollectionsService {
  constructor(private readonly ds: DataSource, private readonly clock: BusinessClock) {}

  async queue(): Promise<CollectionsQueueRow[]> {
    const businessDate = this.clock.businessDate();
    const loans = await this.ds.getRepository(LoanAccount).find();
    if (loans.length === 0) return [];
    const ids = loans.map((l) => l.id);

    const installments = await this.ds.getRepository(InstallmentRow)
      .createQueryBuilder('i').where('i.loan_account_id IN (:...ids)', { ids }).getMany();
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

    const rows: CollectionsQueueRow[] = [];
    for (const loan of loans) {
      const schedule = byLoan.get(loan.id) ?? [];
      const days = dpd(schedule, businessDate);
      const b = bucket(days);
      if (!b) continue;
      const act = latestOf.get(loan.id);
      rows.push({
        loanAccountId: loan.id,
        accountNumber: loan.accountNumber,
        borrowerName: nameOf.get(loan.id) ?? '',
        dpd: days,
        bucket: b,
        overdueCentavos: overdueCentavos(schedule, businessDate),
        outstandingPrincipalCentavos: outstandingPrincipalCentavos(schedule),
        nextAction: nextAction(b),
        latestActivity: act
          ? { occurredAt: act.occurredAt.toISOString(), channel: act.channel, summary: act.summary, automated: act.automated }
          : null,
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
    const schedule = (await this.ds.getRepository(InstallmentRow).find({ where: { loanAccountId: id } }))
      .sort((a, b) => a.number - b.number);
    const days = dpd(schedule, businessDate);
    const b = bucket(days);

    const borrower: { full_name: string }[] = await this.ds.createQueryBuilder()
      .select('ap.full_name', 'full_name')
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
    return {
      loanAccountId: loan.id,
      accountNumber: loan.accountNumber,
      borrowerName: borrower[0]?.full_name ?? '',
      dpd: days,
      bucket: b,
      overdueCentavos: overdueCentavos(schedule, businessDate),
      outstandingPrincipalCentavos: outstandingPrincipalCentavos(schedule),
      nextAction: b ? nextAction(b) : null,
      installments: schedule.map((i) => ({ number: i.number, dueDate: i.dueDate, totalCentavos: i.totalCentavos, paidCentavos: i.paidCentavos })),
      history: history.map((h) => ({
        id: String(h.id), occurredAt: new Date(h.occurred_at).toISOString(), channel: h.channel, outcome: h.outcome,
        summary: h.summary, automated: h.automated, actorName: h.actor_name,
      })),
      contactRules: contactRules({ now: this.clock.now(), contactsToday, dpd: days }),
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
      const now = this.clock.now();
      const businessDate = this.clock.businessDate();
      const schedule = await m.getRepository(InstallmentRow).find({ where: { loanAccountId: id } });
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

  /** Activities on a loan whose occurred_at falls on `businessDate` in Asia/Manila (automated reminders included). */
  private async contactsOn(m: { query: DataSource['query'] }, loanId: string, businessDate: string): Promise<number> {
    const rows: { n: number }[] = await m.query(
      `SELECT count(*)::int AS n FROM collection_activity WHERE loan_account_id = $1 AND (occurred_at AT TIME ZONE 'Asia/Manila')::date = $2::date`,
      [loanId, businessDate],
    );
    return Number(rows[0].n);
  }
}

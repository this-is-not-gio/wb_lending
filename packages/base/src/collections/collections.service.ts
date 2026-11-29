import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { InstallmentRow, LoanAccount } from '../booking/booking.entities';
import { Application } from '../application/application.entity';
import { Applicant } from '../catalog/applicant.entity';
import { CollectionActivity } from './collection-activity.entity';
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
}

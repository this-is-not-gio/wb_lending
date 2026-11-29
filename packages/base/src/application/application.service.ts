import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { AuthUser, Grade, UnprocessableProblem } from '@wb-lending/core';
import { Applicant } from '../catalog/applicant.entity';
import { Product } from '../catalog/product.entity';
import { price } from '../booking/schedule/pricing';
import { DecisionRecord } from '../decisioning/decision-record.entity';
import { ReviewAction } from '../review/review-action.entity';
import { Staff } from '../staff/staff.entity';
import { BookingRequest, DisbursementRecord, InstallmentRow, LoanAccount } from '../booking/booking.entities';
import { DecisioningService } from '../decisioning/decisioning.service';
import { Application, ApplicationStatus } from './application.entity';
import { ActivityHistory } from './activity-history.entity';
import { CreateApplicationDto, ListApplicationsQuery } from './application.dto';
import { productLimitErrors } from './product-limits';
import { recordHistory, type TransitionOptions } from './transition';
import { policyFor, slaFor, type SlaState } from './sla';


/** Extra fields of each list row (work queues). Null where they do not apply. */
export interface QueueFields {
  grade: string | null;
  /** Staff label of the first decision reason. */
  reason: string | null;
  /** Owner queue of the current status; null for closed statuses. */
  owner: string | null;
  /** The loan officer who created the case; null if the staff record is gone. */
  officer: { name: string; role: string } | null;
  stageEnteredAt: Date;
  slaDueAt: string | null;
  slaMinutesLeft: number | null;
  slaState: SlaState | null;
}

export type ApplicationListView = ApplicationView & QueueFields;

export interface ApplicationView {
  id: string;
  reference: string;
  status: string;
  amount: number;
  tenorMonths: number;
  purpose: string;
  createdById: string;
  createdAt: Date;
  applicant: { id: string; fullName: string };
  product: { id: string; code: string; name: string };
}

@Injectable()
export class ApplicationService {
  private readonly logger = new Logger(ApplicationService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly decisioning: DecisioningService,
  ) {}

  async create(dto: CreateApplicationDto, actor: AuthUser, opts?: TransitionOptions): Promise<ApplicationView & { decision: DecisionRecord | null }> {
    const [applicant, product] = await Promise.all([
      this.ds.getRepository(Applicant).findOneBy({ id: dto.applicantId }),
      this.ds.getRepository(Product).findOneBy({ id: dto.productId }),
    ]);
    const missing: string[] = [];
    if (!applicant) missing.push('applicantId does not match a known applicant');
    if (!product) missing.push('productId does not match a known product');
    if (!applicant || !product) throw new UnprocessableProblem('Unknown applicant or product.', missing);

    const errors = productLimitErrors(product, dto.amount, dto.tenorMonths);
    if (errors.length) {
      throw new UnprocessableProblem(`Application is outside product ${product.code} limits.`, errors);
    }

    const id = await this.ds.transaction(async (m) => {
      const saved = await m.save(
        m.create(Application, {
          applicantId: applicant.id,
          productId: product.id,
          amountCentavos: dto.amount,
          tenorMonths: dto.tenorMonths,
          purpose: dto.purpose.trim(),
          status: ApplicationStatus.SUBMITTED,
          createdById: actor.id,
          // Backdating is for the demo seed only: no controller or DTO passes `opts`.
          ...(opts?.at ? { createdAt: opts.at } : {}),
        }),
      );
      await recordHistory(m, saved.id, null, ApplicationStatus.SUBMITTED, actor, 'Application submitted', opts);
      return saved.id;
    });
    // The application is now saved as SUBMITTED. The decision runs in its own transaction (design D1);
    // if it fails the case stays SUBMITTED and the officer retries via POST /applications/:id/decision.
    try {
      await this.decisioning.decide(id, opts);
    } catch (e) {
      this.logger.error(`Automated decision failed for application ${id}: ${(e as Error).message}`);
    }
    const { application, decision } = await this.get(id);
    return { ...application, decision };
  }

  async list(query: ListApplicationsQuery = {}): Promise<ApplicationListView[]> {
    const qb = this.ds
      .getRepository(Application)
      .createQueryBuilder('a')
      .innerJoinAndSelect('a.applicant', 'applicant')
      .innerJoinAndSelect('a.product', 'product')
      // One grouped subquery for stage entry (latest history row into each status), not one query per row.
      .leftJoin(
        (sub) =>
          sub
            .select('h.applicationId', 'application_id')
            .addSelect('h.toStatus', 'to_status')
            .addSelect('MAX(h.createdAt)', 'entered_at')
            .from(ActivityHistory, 'h')
            .groupBy('h.applicationId')
            .addGroupBy('h.toStatus'),
        'stage',
        'stage.application_id = a.id AND stage.to_status = a.status',
      )
      .addSelect('stage.entered_at', 'stage_entered_at')
      .leftJoinAndMapOne('a.decision', DecisionRecord, 'd', 'd.applicationId = a.id')
      .orderBy('a.createdAt', 'DESC')
      .addOrderBy('a.reference', 'DESC');
    if (query.status) qb.andWhere('a.status = :status', { status: query.status });
    if (query.q) {
      // q is a literal substring: escape LIKE metacharacters (backslash first).
      const like = `%${query.q.replace(/[\\%_]/g, '\\$&')}%`;
      qb.andWhere('(applicant.fullName ILIKE :like OR a.reference ILIKE :like)', { like });
    }
    if (query.limit) qb.limit(query.limit);
    const { entities, raw } = await qb.getRawAndEntities();
    const entered = new Map<string, Date>(raw.map((r) => [r.a_id as string, r.stage_entered_at as Date]));
    const now = new Date();
    const creatorIds = [...new Set(entities.map((a) => a.createdById))];
    const creators = creatorIds.length ? await this.ds.getRepository(Staff).findBy({ id: In(creatorIds) }) : [];
    const officers = new Map(creators.map((c) => [c.id, { name: c.name, role: c.role as string }]));
    return entities.map((a) =>
      toListView(a, (a as Application & { decision?: DecisionRecord | null }).decision ?? null, entered.get(a.id) ?? a.createdAt, now, officers.get(a.createdById) ?? null),
    );
  }

  async get(id: string) {
    const app = await this.ds.getRepository(Application).findOne({
      where: { id },
      relations: { applicant: true, product: true },
    });
    if (!app) throw new NotFoundException(`Application ${id} was not found.`);
    const history = await this.ds.getRepository(ActivityHistory).find({
      where: { applicationId: id },
      order: { id: 'ASC' },
    });
    const decision = await this.ds.getRepository(DecisionRecord).findOneBy({ applicationId: id });
    const actions = await this.ds.getRepository(ReviewAction).find({ where: { applicationId: id }, order: { id: 'ASC' } });
    const actors = actions.length
      ? await this.ds.getRepository(Staff).findBy({ id: In([...new Set(actions.map((a) => a.actorId))]) })
      : [];
    const names = new Map(actors.map((a) => [a.id, a.name]));
    const booking = await this.ds.getRepository(BookingRequest).findOne({ where: { applicationId: id }, order: { createdAt: 'DESC' } });
    const loanAccount = await this.ds.getRepository(LoanAccount).findOneBy({ applicationId: id });
    const schedule = loanAccount
      ? await this.ds.getRepository(InstallmentRow).find({ where: { loanAccountId: loanAccount.id }, order: { number: 'ASC' } })
      : [];
    const disbursement = loanAccount ? await this.ds.getRepository(DisbursementRecord).findOneBy({ loanAccountId: loanAccount.id }) : null;
    return {
      application: toView(app),
      approvedTerms: approvedTerms(app, decision),
      reviewActions: actions.map((a) => ({ ...a, actorName: names.get(a.actorId) ?? null })),
      applicant: app.applicant!,
      product: app.product!,
      decision,
      bookingRequest: booking && {
        id: booking.id,
        status: booking.status,
        preparedBy: booking.preparedBy,
        checkedBy: booking.checkedBy,
        amount: booking.amountCentavos,
        tenorMonths: booking.tenorMonths,
        grade: booking.grade,
        monthlyRateBps: booking.monthlyRateBps,
        totalInterestCentavos: booking.totalInterestCentavos,
        processingFeeCentavos: booking.processingFeeCentavos,
        totalRepayableCentavos: booking.totalRepayableCentavos,
        firstDueDate: booking.firstDueDate,
        lastError: booking.lastError,
        rejectNote: booking.rejectNote,
        createdAt: booking.createdAt,
      },
      loanAccount: loanAccount && {
        id: loanAccount.id,
        accountNumber: loanAccount.accountNumber,
        principalCentavos: loanAccount.principalCentavos,
        tenorMonths: loanAccount.tenorMonths,
        grade: loanAccount.grade,
        monthlyRateBps: loanAccount.monthlyRateBps,
        totalInterestCentavos: loanAccount.totalInterestCentavos,
        processingFeeCentavos: loanAccount.processingFeeCentavos,
        totalRepayableCentavos: loanAccount.totalRepayableCentavos,
        firstDueDate: loanAccount.firstDueDate,
      },
      schedule: schedule.map((i) => ({
        number: i.number,
        dueDate: i.dueDate,
        principalCentavos: i.principalCentavos,
        interestCentavos: i.interestCentavos,
        totalCentavos: i.totalCentavos,
      })),
      disbursement: disbursement && {
        reference: disbursement.reference,
        amountCentavos: disbursement.amountCentavos,
        createdAt: disbursement.createdAt,
      },
      history: history.map((h) => ({
        actorId: h.actorId,
        actorName: h.actorName,
        actorRole: h.actorRole,
        action: h.action,
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        createdAt: h.createdAt,
      })),
    };
  }
}

export interface ApprovedTerms {
  amount: number;
  tenorMonths: number;
  grade: Grade;
  monthlyPaymentCentavos: number;
}

/**
 * Terms booking uses (design D4): the reviewed terms after approval, or the requested terms and decision grade
 * for a case the engine auto-approved. The monthly payment is derived by price(), never stored.
 */
export function approvedTerms(app: Application, decision: DecisionRecord | null): ApprovedTerms | null {
  if (app.status !== ApplicationStatus.APPROVED) return null;
  const grade = (app.approvedGrade ?? decision?.grade) as Grade | null | undefined;
  if (!grade) return null;
  const amount = app.approvedAmountCentavos ?? app.amountCentavos;
  const tenorMonths = app.approvedTenorMonths ?? app.tenorMonths;
  return { amount, tenorMonths, grade, monthlyPaymentCentavos: price(amount, tenorMonths, grade).installmentCentavos };
}

function toView(a: Application): ApplicationView {
  return {
    id: a.id,
    reference: a.reference,
    status: a.status,
    amount: a.amountCentavos,
    tenorMonths: a.tenorMonths,
    purpose: a.purpose,
    createdById: a.createdById,
    createdAt: a.createdAt,
    applicant: { id: a.applicant!.id, fullName: a.applicant!.fullName },
    product: { id: a.product!.id, code: a.product!.code, name: a.product!.name },
  };
}

function toListView(
  a: Application,
  decision: DecisionRecord | null,
  stageEnteredAt: Date,
  now: Date,
  officer: { name: string; role: string } | null,
): ApplicationListView {
  const sla = slaFor(a.status, new Date(stageEnteredAt), now);
  return {
    ...toView(a),
    grade: decision?.grade ?? null,
    reason: decision?.reasons?.[0]?.staff ?? null,
    owner: policyFor(a.status)?.owner ?? null,
    officer,
    stageEnteredAt: new Date(stageEnteredAt),
    slaDueAt: sla ? sla.dueAt.toISOString() : null,
    slaMinutesLeft: sla ? sla.minutesLeft : null,
    slaState: sla ? sla.state : null,
  };
}

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { AuthUser, Grade, UnprocessableProblem } from '@wb-lending/core';
import { Applicant } from '../catalog/applicant.entity';
import { DocumentType } from '../documents/document-type';
import { DocumentFile } from '../documents/document.entity';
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
import { recordHistory } from './transition';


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

  async create(dto: CreateApplicationDto, actor: AuthUser): Promise<ApplicationView & { decision: DecisionRecord | null }> {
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

    await this.checkDocuments(product, dto.documentIds, actor);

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
        }),
      );
      // The affected-row check guards a race: a document attached by another submission since the check above.
      const attached = await m
        .createQueryBuilder()
        .update(DocumentFile)
        .set({ applicationId: saved.id })
        .where('id IN (:...ids) AND application_id IS NULL', { ids: dto.documentIds })
        .execute();
      if (attached.affected !== dto.documentIds.length) {
        throw new UnprocessableProblem('One or more documents are already attached to another application.');
      }
      await recordHistory(m, saved.id, null, ApplicationStatus.SUBMITTED, actor, 'Application submitted');
      return saved.id;
    });
    // The application is now saved as SUBMITTED. The decision runs in its own transaction (design D1);
    // if it fails the case stays SUBMITTED and the officer retries via POST /applications/:id/decision.
    try {
      await this.decisioning.decide(id);
    } catch (e) {
      this.logger.error(`Automated decision failed for application ${id}: ${(e as Error).message}`);
    }
    const { application, decision } = await this.get(id);
    return { ...application, decision };
  }

  /** Every document must exist, be unattached and be the actor's; together they must cover the product's required types. */
  private async checkDocuments(product: Product, documentIds: string[], actor: AuthUser): Promise<void> {
    const docs = await this.ds.getRepository(DocumentFile).findBy({ id: In(documentIds) });
    const byId = new Map(docs.map((d) => [d.id, d]));
    const errors: string[] = [];
    for (const docId of documentIds) {
      const d = byId.get(docId);
      if (!d) errors.push(`Document ${docId} was not found.`);
      else if (d.applicationId) errors.push(`Document ${docId} is already attached to an application.`);
      else if (d.uploadedById !== actor.id) errors.push(`Document ${docId} was uploaded by another user.`);
    }
    const covered = new Set(docs.map((d) => d.type));
    for (const req of product.requiredDocuments ?? []) {
      if (!covered.has(req.type)) errors.push(`Missing required document: ${req.label}`);
    }
    if (errors.length) throw new UnprocessableProblem('The application documents are not acceptable.', errors);
  }

  async list(query: ListApplicationsQuery = {}): Promise<ApplicationView[]> {
    const qb = this.ds
      .getRepository(Application)
      .createQueryBuilder('a')
      .innerJoinAndSelect('a.applicant', 'applicant')
      .innerJoinAndSelect('a.product', 'product')
      .orderBy('a.createdAt', 'DESC')
      .addOrderBy('a.reference', 'DESC');
    if (query.status) qb.andWhere('a.status = :status', { status: query.status });
    if (query.q) {
      // q is a literal substring: escape LIKE metacharacters (backslash first).
      const like = `%${query.q.replace(/[\\%_]/g, '\\$&')}%`;
      qb.andWhere('(applicant.fullName ILIKE :like OR a.reference ILIKE :like)', { like });
    }
    if (query.limit) qb.limit(query.limit);
    return (await qb.getMany()).map(toView);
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
    const docs = await this.ds.getRepository(DocumentFile).find({
      where: { applicationId: id },
      relations: { uploadedBy: true },
      order: { uploadedAt: 'ASC', id: 'ASC' },
    });
    const labels = new Map((app.product!.requiredDocuments ?? []).map((r) => [r.type, r.label]));
    return {
      application: toView(app),
      documents: docs.map((d) => ({
        id: d.id,
        type: d.type,
        label: labels.get(d.type as DocumentType) ?? d.type,
        fileName: d.fileName,
        sizeBytes: d.sizeBytes,
        contentType: d.contentType,
        uploadedBy: { id: d.uploadedById, name: d.uploadedBy?.name ?? null },
        uploadedAt: d.uploadedAt,
      })),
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

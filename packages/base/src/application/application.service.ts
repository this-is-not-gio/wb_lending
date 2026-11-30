import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { AuthUser, Grade, UnprocessableProblem } from '@wb-lending/core';
import { Applicant } from '../catalog/applicant.entity';
import { DocumentType } from '../documents/document-type';
import { DocumentFile } from '../documents/document.entity';
import { Product } from '../catalog/product.entity';
import { price } from '../booking/schedule/pricing';
import { AmlEscalation } from '../compliance/aml-escalation.entity';
import { toEscalationView } from '../compliance/compliance.service';
import { DecisionRecord } from '../decisioning/decision-record.entity';
import { InformationRequest } from '../information-request/information-request.entity';
import { loadCommittee } from '../review/committee/committee.read';
import { ReviewAction } from '../review/review-action.entity';
import { Staff } from '../staff/staff.entity';
import { SignatureCertificate } from '../portal/portal.entities';
import { BookingRequest, DisbursementRecord, LoanAccount } from '../booking/booking.entities';
import { bookingChecklist } from '../booking/booking-checklist';
import { liveInstallmentsOf } from '../booking/installments';
import { DecisioningService } from '../decisioning/decisioning.service';
import { Application, ApplicationStatus } from './application.entity';
import { ActivityHistory } from './activity-history.entity';
import { CreateApplicationDto, ListApplicationsQuery, SaveDraftDto } from './application.dto';
import { ApplicationDraft } from './draft.entity';
import { DRAFT_STATUS, recordDraftHistory } from './draft-history.entity';
import { draftFlags } from './draft-flags';
import type { RequiredDocument } from '../documents/document-type';
import type { EntityManager } from 'typeorm';
import { productLimitErrors } from './product-limits';
import { recordHistory, type TransitionOptions } from './transition';
import { AWAITING_SCREENING_SQL } from '../screening/screening-checks';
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

  /** Creates an application; with `draftId` it is the submission of that officer's draft (same checks, draft removed). */
  async create(
    dto: CreateApplicationDto,
    actor: AuthUser,
    opts?: TransitionOptions,
    draftId?: string,
    /** Runs inside the creation transaction (the portal stores the borrower's consents with it). */
    inTx?: (m: EntityManager, applicationId: string) => Promise<void>,
  ): Promise<ApplicationView & { decision: DecisionRecord | null }> {
    const draft = draftId ? await this.ownDraft(draftId, actor) : null;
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

    // Documents are optional: omitted or empty is fine, and a missing document never rejects the application.
    const documentIds = dto.documentIds ?? [];
    await this.checkDocuments(documentIds, actor, draftId);

    const id = await this.ds.transaction(async (m) => {
      if (draftId) {
        // Deleting inside the transaction makes a second concurrent submit of the same draft fail with 404.
        const removed = await m.getRepository(ApplicationDraft).delete({ id: draftId, createdById: actor.id });
        if (!removed.affected) throw new NotFoundException(`Draft ${draftId} was not found.`);
      }
      const saved = await m.save(
        m.create(Application, {
          applicantId: applicant.id,
          productId: product.id,
          // Pinned: decisioning and later checks use this version, never a version published afterwards.
          productVersionId: product.currentVersionId,
          amountCentavos: dto.amount,
          tenorMonths: dto.tenorMonths,
          purpose: dto.purpose.trim(),
          status: ApplicationStatus.SUBMITTED,
          createdById: actor.id,
          // Backdating is for the demo seed only: no controller or DTO passes `opts`.
          ...(opts?.at ? { createdAt: opts.at } : {}),
        }),
      );
      if (documentIds.length) {
        // The affected-row check guards a race: a document attached by another submission since the check above.
        const attached = await m
          .createQueryBuilder()
          .update(DocumentFile)
          .set({ applicationId: saved.id, draftId: null })
          .where('id IN (:...ids) AND application_id IS NULL AND (draft_id IS NULL OR draft_id = :draftId)', { ids: documentIds, draftId: draftId ?? null })
          .execute();
        if (attached.affected !== documentIds.length) {
          throw new UnprocessableProblem('One or more documents are already attached to another application or draft.');
        }
      }
      await recordHistory(m, saved.id, null, ApplicationStatus.SUBMITTED, actor, 'Application submitted', opts);
      if (draft) {
        // Design 7/8: the case history notes where the draft came from; the draft history records the submit.
        await recordHistory(m, saved.id, ApplicationStatus.SUBMITTED, ApplicationStatus.SUBMITTED, actor, `Created from ${draft.source}`, opts);
        await recordDraftHistory(m, { draftId: draft.id, intakeBatchId: draft.intakeBatchId, actor, action: 'Submitted', from: DRAFT_STATUS, to: ApplicationStatus.SUBMITTED });
      }
      if (inTx) await inTx(m, saved.id);
      return saved.id;
    });
    // The application is now saved as SUBMITTED. The decision runs in its own transaction (design D1);
    // if it fails the case stays SUBMITTED and the officer retries via POST /applications/:id/decision.
    try {
      await this.decisioning.decide(id, opts);
    } catch (e) {
      this.logger.error(`Automated decision failed for application ${id}: ${(e as Error).message}`);
    }
    const { application, decision } = await this.get(id, actor);
    return { ...application, decision };
  }

  /** Every document given must exist, be unattached and be the actor's. Coverage of the product's listed types is not checked: documents are optional. */
  private async checkDocuments(documentIds: string[], actor: AuthUser, draftId?: string): Promise<void> {
    if (!documentIds.length) return;
    const docs = await this.ds.getRepository(DocumentFile).findBy({ id: In(documentIds) });
    const byId = new Map(docs.map((d) => [d.id, d]));
    const errors: string[] = [];
    for (const docId of documentIds) {
      const d = byId.get(docId);
      if (!d) errors.push(`Document ${docId} was not found.`);
      else if (d.applicationId || (d.draftId && d.draftId !== draftId)) errors.push(`Document ${docId} is already attached to an application.`);
      else if (d.uploadedById !== actor.id) errors.push(`Document ${docId} was uploaded by another user.`);
    }
    if (errors.length) throw new UnprocessableProblem('The application documents are not acceptable.', errors);
  }

  /** A draft the actor created, or 404 (another officer's draft is never confirmed to exist). */
  private async ownDraft(id: string, actor: AuthUser): Promise<ApplicationDraft> {
    const draft = await this.ds.getRepository(ApplicationDraft).findOneBy({ id, createdById: actor.id });
    if (!draft) throw new NotFoundException(`Draft ${id} was not found.`);
    return draft;
  }

  /** Saves a new draft, or replaces the actor's draft `id`. Only completeness is lenient; everything given is checked. */
  async saveDraft(dto: SaveDraftDto, actor: AuthUser, id?: string) {
    const existing = id ? await this.ownDraft(id, actor) : null;
    const [applicant, product] = await Promise.all([
      this.ds.getRepository(Applicant).findOneBy({ id: dto.applicantId }),
      dto.productId ? this.ds.getRepository(Product).findOneBy({ id: dto.productId }) : Promise.resolve(null),
    ]);
    const errors: string[] = [];
    if (!applicant) errors.push('applicantId does not match a known applicant');
    if (dto.productId && !product) errors.push('productId does not match a known product');
    if (errors.length) throw new UnprocessableProblem('Unknown applicant or product.', errors);
    if (product && dto.amount !== undefined && dto.tenorMonths !== undefined) {
      const limits = productLimitErrors(product, dto.amount, dto.tenorMonths);
      if (limits.length) throw new UnprocessableProblem(`Draft is outside product ${product.code} limits.`, limits);
    }
    const documentIds = dto.documentIds ?? [];
    const docs = await this.checkDraftDocuments(documentIds, actor, existing?.id);
    const flags = draftFlags({
      product,
      amountCentavos: dto.amount ?? null,
      tenorMonths: dto.tenorMonths ?? null,
      documentTypes: docs.map((d) => d.type),
      fallbackRequired: product ? undefined : await this.allRequiredDocuments(),
    });

    const savedId = await this.ds.transaction(async (m) => {
      const saved = await m.save(
        m.create(ApplicationDraft, {
          ...(existing ? { id: existing.id } : {}),
          applicantId: dto.applicantId,
          productId: dto.productId ?? null,
          amountCentavos: dto.amount ?? null,
          tenorMonths: dto.tenorMonths ?? null,
          purpose: dto.purpose?.trim() || null,
          // The source never changes: an imported draft keeps its intake source when saved from the form.
          source: existing?.source ?? 'Form',
          intakeBatchId: existing?.intakeBatchId ?? null,
          flags,
          createdById: actor.id,
        }),
      );
      await claimDraftDocuments(m, saved.id, documentIds);
      await recordDraftHistory(m, {
        draftId: saved.id,
        intakeBatchId: saved.intakeBatchId,
        actor,
        action: existing ? 'Draft updated' : 'Draft saved',
        from: existing ? DRAFT_STATUS : null,
        to: DRAFT_STATUS,
      });
      return saved.id;
    });
    return this.getDraft(savedId, actor);
  }

  /** Documents required by any product: what a draft without a product is flagged for. */
  async allRequiredDocuments(): Promise<RequiredDocument[]> {
    const products = await this.ds.getRepository(Product).find({ order: { code: 'ASC' } });
    const byType = new Map<string, RequiredDocument>();
    for (const p of products) for (const r of p.requiredDocuments ?? []) if (!byType.has(r.type)) byType.set(r.type, r);
    return [...byType.values()];
  }

  /** Each document must exist, be the actor's, and be free or already on this draft. Required coverage is checked at submit. */
  async checkDraftDocuments(documentIds: string[], actor: AuthUser, draftId?: string): Promise<DocumentFile[]> {
    if (!documentIds.length) return [];
    const docs = await this.ds.getRepository(DocumentFile).findBy({ id: In(documentIds) });
    const byId = new Map(docs.map((d) => [d.id, d]));
    const errors: string[] = [];
    for (const docId of documentIds) {
      const d = byId.get(docId);
      if (!d) errors.push(`Document ${docId} was not found.`);
      else if (d.applicationId || (d.draftId && d.draftId !== draftId)) errors.push(`Document ${docId} is already attached to an application.`);
      else if (d.uploadedById !== actor.id) errors.push(`Document ${docId} was uploaded by another user.`);
    }
    if (errors.length) throw new UnprocessableProblem('The draft documents are not acceptable.', errors);
    return docs;
  }

  async listDrafts(actor: AuthUser) {
    const drafts = await this.ds.getRepository(ApplicationDraft).find({
      where: { createdById: actor.id },
      relations: { applicant: true, product: true },
      order: { updatedAt: 'DESC', id: 'DESC' },
    });
    return drafts.map(toDraftSummary);
  }

  async getDraft(id: string, actor: AuthUser) {
    await this.ownDraft(id, actor);
    const draft = await this.ds.getRepository(ApplicationDraft).findOneOrFail({
      where: { id },
      relations: { applicant: true, product: true },
    });
    const docs = await this.ds.getRepository(DocumentFile).find({ where: { draftId: id }, order: { uploadedAt: 'ASC', id: 'ASC' } });
    const labels = new Map((draft.product?.requiredDocuments ?? []).map((r) => [r.type, r.label]));
    return {
      ...toDraftSummary(draft),
      documents: docs.map((d) => ({
        id: d.id,
        type: d.type,
        label: labels.get(d.type as DocumentType) ?? d.type,
        fileName: d.fileName,
        sizeBytes: d.sizeBytes,
        contentType: d.contentType,
      })),
    };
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
    if (query.awaiting === 'aml-screening') qb.andWhere(AWAITING_SCREENING_SQL);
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

  /** Full case view; `viewer` is the signed-in user, for the viewer-relative booking checklist. */
  async get(id: string, viewer: AuthUser) {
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
    const escalation = await this.ds.getRepository(AmlEscalation).findOneBy({ applicationId: id });
    const actions = await this.ds.getRepository(ReviewAction).find({ where: { applicationId: id }, order: { id: 'ASC' } });
    const actors = actions.length
      ? await this.ds.getRepository(Staff).findBy({ id: In([...new Set(actions.map((a) => a.actorId))]) })
      : [];
    const names = new Map(actors.map((a) => [a.id, a.name]));
    const booking = await this.ds.getRepository(BookingRequest).findOne({ where: { applicationId: id }, order: { createdAt: 'DESC' } });
    const loanAccount = await this.ds.getRepository(LoanAccount).findOneBy({ applicationId: id });
    const schedule = loanAccount
      ? await liveInstallmentsOf(this.ds, loanAccount.id)
      : [];
    const disbursement = loanAccount ? await this.ds.getRepository(DisbursementRecord).findOneBy({ loanAccountId: loanAccount.id }) : null;
    const docs = await this.ds.getRepository(DocumentFile).find({
      where: { applicationId: id },
      relations: { uploadedBy: true },
      order: { uploadedAt: 'ASC', id: 'ASC' },
    });
    const labels = new Map((app.product!.requiredDocuments ?? []).map((r) => [r.type, r.label]));
    const terms = approvedTerms(app, decision);
    const preparer = booking ? await this.ds.getRepository(Staff).findOneBy({ id: booking.preparedBy }) : null;
    const checklist = bookingChecklist({
      status: app.status,
      // Once a request is prepared the case leaves APPROVED; its frozen terms are the approved terms.
      approvedTerms: terms ?? (booking ? { amount: booking.amountCentavos, tenorMonths: booking.tenorMonths, grade: booking.grade as Grade } : null),
      decision,
      requiredDocuments: app.product!.requiredDocuments ?? [],
      documents: docs,
      bookingRequest: booking && { status: booking.status, preparedBy: booking.preparedBy, preparedByName: preparer?.name ?? null },
      viewerId: viewer.id,
    });
    const certificate = await this.ds.getRepository(SignatureCertificate).findOneBy({ applicationId: id });
    const requests = await this.ds.getRepository(InformationRequest).find({ where: { applicationId: id }, order: { requestedAt: 'ASC', id: 'ASC' } });
    const openRequest = requests.find((r) => r.status === 'OPEN') ?? null;
    const peopleIds = [app.assignedOfficerId, openRequest?.requestedBy].filter((x): x is string => !!x);
    const people = peopleIds.length ? await this.ds.getRepository(Staff).findBy({ id: In(peopleIds) }) : [];
    const personName = (staffId: string) => people.find((p) => p.id === staffId)?.name ?? null;
    return {
      application: toView(app),
      bookingChecklist: checklist,
      /** Informational: the officer the case was last reassigned to, or null. It never restricts who can act. */
      assignedOfficer: app.assignedOfficerId ? { id: app.assignedOfficerId, name: personName(app.assignedOfficerId) } : null,
      openInformationRequest: openRequest && {
        id: openRequest.id,
        items: openRequest.items,
        message: openRequest.message,
        requestedBy: { id: openRequest.requestedBy, name: personName(openRequest.requestedBy) },
        requestedAt: openRequest.requestedAt,
        /** When and what the borrower answered through the portal (latest wins); null until they respond. */
        borrowerRespondedAt: openRequest.borrowerRespondedAt,
        borrowerNote: openRequest.borrowerNote,
      },
      /** Every request ever sent, oldest first. Display only: COMPLIED means the officer marked it so; nothing was checked. */
      informationRequests: requests.map((r) => ({ id: r.id, items: r.items, message: r.message, status: r.status, requestedAt: r.requestedAt, closedAt: r.closedAt, borrowerRespondedAt: r.borrowerRespondedAt, borrowerNote: r.borrowerNote })),
      signatureCertificate: certificate && {
        envelopeId: certificate.envelopeId,
        signerName: certificate.signerName,
        signedAt: certificate.signedAt,
        documentHash: certificate.documentHash,
        termsVersion: certificate.termsVersion,
        channel: certificate.channel,
      },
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
      approvedTerms: terms,
      committee: await loadCommittee(this.ds, id),
      reviewActions: actions.map((a) => ({ ...a, actorName: names.get(a.actorId) ?? null })),
      applicant: app.applicant!,
      product: app.product!,
      decision,
      /** Read-only AML escalation to Compliance (PRD F6), or null. */
      amlEscalation: escalation ? toEscalationView(escalation) : null,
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

/** Statuses in which the approved terms are open or agreed but not yet booked: approved, offer sent, accepted, signed. */
const TERMS_STATUSES: ApplicationStatus[] = [ApplicationStatus.APPROVED, ApplicationStatus.OFFER_SENT, ApplicationStatus.OFFER_ACCEPTED, ApplicationStatus.SIGNED];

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
  if (!TERMS_STATUSES.includes(app.status as ApplicationStatus)) return null;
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

export function toDraftSummary(d: ApplicationDraft) {
  return {
    id: d.id,
    applicant: { id: d.applicant!.id, fullName: d.applicant!.fullName },
    product: d.product ? { id: d.product.id, code: d.product.code, name: d.product.name } : null,
    amount: d.amountCentavos,
    tenorMonths: d.tenorMonths,
    purpose: d.purpose,
    source: d.source,
    flags: d.flags ?? [],
    intakeBatchId: d.intakeBatchId,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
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

/**
 * Releases the draft's documents left out, then claims the ones kept (a document is on a draft or an application,
 * never both). Must run in the draft's transaction.
 */
export async function claimDraftDocuments(m: EntityManager, draftId: string, documentIds: string[]): Promise<void> {
  const release = m.createQueryBuilder().update(DocumentFile).set({ draftId: null }).where('draft_id = :id', { id: draftId });
  if (documentIds.length) release.andWhere('id NOT IN (:...ids)', { ids: documentIds });
  await release.execute();
  if (!documentIds.length) return;
  const claimed = await m
    .createQueryBuilder()
    .update(DocumentFile)
    .set({ draftId })
    .where('id IN (:...ids) AND application_id IS NULL AND (draft_id IS NULL OR draft_id = :draft)', { ids: documentIds, draft: draftId })
    .execute();
  if (claimed.affected !== documentIds.length) {
    throw new UnprocessableProblem('One or more documents are already attached to another application or draft.');
  }
}

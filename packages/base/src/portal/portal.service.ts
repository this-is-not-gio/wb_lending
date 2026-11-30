import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { AuthUser, UnprocessableProblem } from '@wb-lending/core';
import { Application, ApplicationStatus } from '../application/application.entity';
import { ApplicationService } from '../application/application.service';
import { recordHistory } from '../application/transition';
import { Applicant } from '../catalog/applicant.entity';
import { DecisionRecord } from '../decisioning/decision-record.entity';
import { DocumentFile } from '../documents/document.entity';
import { InformationRequest } from '../information-request/information-request.entity';
import { TERMS_VERSION } from './agreement';
import { toBorrowerStatus } from './borrower-status';
import { offerTermsOf } from './offer-terms';
import { PortalAccessService } from './portal-access.service';
import { ApplicationConsent, SignatureCertificate } from './portal.entities';
import { InfoResponseDto, PortalCreateApplicationDto } from './portal.dto';

const OFFER_STATUSES: string[] = [ApplicationStatus.OFFER_SENT, ApplicationStatus.OFFER_ACCEPTED, ApplicationStatus.SIGNED];

/** Borrower-facing application reads and self-service writes. Responses are whitelisted DTOs, never entities (design D6). */
@Injectable()
export class PortalService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly applications: ApplicationService,
    private readonly access: PortalAccessService,
  ) {}

  async applicants() {
    const rows = await this.ds.getRepository(Applicant).find({ order: { fullName: 'ASC' } });
    return rows.map((a) => ({ id: a.id, fullName: a.fullName }));
  }

  async list(user: AuthUser) {
    const apps = await this.ds.getRepository(Application).find({
      where: { applicantId: user.id },
      relations: { product: true },
      order: { createdAt: 'DESC', reference: 'DESC' },
    });
    return apps.map((a) => ({
      id: a.id,
      reference: a.reference,
      product: a.product!.name,
      amount: a.amountCentavos,
      tenorMonths: a.tenorMonths,
      borrowerStatus: toBorrowerStatus(a.status),
      submittedAt: a.createdAt,
    }));
  }

  /** Full borrower view of one owned application. */
  async get(id: string, user: AuthUser) {
    await this.access.loadOwned(id, user);
    return this.view(id);
  }

  /** The whitelist DTO (design D6). Callers have already checked ownership. */
  async view(id: string) {
    const app = await this.ds.getRepository(Application).findOneOrFail({ where: { id }, relations: { product: true } });
    const hasOffer = OFFER_STATUSES.includes(app.status);
    const decision = hasOffer ? await this.ds.getRepository(DecisionRecord).findOneBy({ applicationId: id }) : null;
    const docs = await this.ds.getRepository(DocumentFile).find({ where: { applicationId: id }, order: { uploadedAt: 'ASC', id: 'ASC' } });
    const open = await this.ds.getRepository(InformationRequest).findOne({ where: { applicationId: id, status: 'OPEN' } });
    const cert = await this.ds.getRepository(SignatureCertificate).findOneBy({ applicationId: id });
    return {
      id: app.id,
      reference: app.reference,
      product: app.product!.name,
      amount: app.amountCentavos,
      tenorMonths: app.tenorMonths,
      purpose: app.purpose,
      borrowerStatus: toBorrowerStatus(app.status),
      submittedAt: app.createdAt,
      documents: docs.map((d) => ({ id: d.id, type: d.type, fileName: d.fileName, sizeBytes: d.sizeBytes })),
      openRequest: open && {
        items: open.items.map((i) => ({ label: i.label })),
        message: open.message,
        requestedAt: open.requestedAt,
        respondedAt: open.borrowerRespondedAt,
        note: open.borrowerNote,
      },
      offer: hasOffer ? offerTermsOf(app, decision) : null,
      offerDeclineReason: app.offerDeclineReason,
      certificate: cert && { envelopeId: cert.envelopeId, signedAt: cert.signedAt, documentHash: cert.documentHash },
    };
  }

  async create(dto: PortalCreateApplicationDto, user: AuthUser) {
    const missing = (['creditCheck', 'dataProcessing', 'terms'] as const).filter((k) => dto.consents?.[k] !== true);
    if (missing.length) {
      throw new UnprocessableProblem('All three consents are required.', missing.map((k) => `consent ${k} is required`));
    }
    // The applicant always comes from the token; any applicantId in the body is ignored.
    const created = await this.applications.create(
      { productId: dto.productId, amount: dto.amount, tenorMonths: dto.tenorMonths, purpose: dto.purpose, documentIds: dto.documentIds, applicantId: user.id },
      user,
      undefined,
      undefined,
      async (m, applicationId) => {
        await m.insert(ApplicationConsent, {
          applicationId,
          creditCheck: true,
          dataProcessing: true,
          terms: true,
          termsVersion: TERMS_VERSION,
          channel: 'PORTAL',
        });
      },
    );
    return this.view(created.id);
  }

  /** The borrower answers the open information request: documents and an optional note (design D5). */
  async respond(id: string, dto: InfoResponseDto, user: AuthUser) {
    const app = await this.access.loadOwned(id, user);
    if (app.status !== ApplicationStatus.INFO_REQUESTED) {
      throw new ConflictException(`There is no open information request on this application (${toBorrowerStatus(app.status).label}).`);
    }
    const documentIds = dto.documentIds ?? [];
    const note = dto.note?.trim() || null;
    if (!documentIds.length && !note) throw new UnprocessableProblem('The response is empty.', ['send at least one document or a note']);
    await this.checkOwnedDocuments(documentIds, user);

    await this.ds.transaction(async (m) => {
      const locked = await m.findOne(Application, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!locked) throw new NotFoundException(`Application ${id} was not found.`);
      if (locked.status !== ApplicationStatus.INFO_REQUESTED) throw new ConflictException('There is no open information request.');
      const req = await m.findOne(InformationRequest, { where: { applicationId: id, status: 'OPEN' }, lock: { mode: 'pessimistic_write' } });
      if (!req) throw new ConflictException('There is no open information request.');
      if (documentIds.length) {
        const attached = await m
          .createQueryBuilder()
          .update(DocumentFile)
          .set({ applicationId: id, draftId: null })
          .where('id IN (:...ids) AND application_id IS NULL AND uploaded_by_applicant_id = :me', { ids: documentIds, me: user.id })
          .execute();
        if (attached.affected !== documentIds.length) throw new UnprocessableProblem('One or more documents are already attached.');
      }
      req.borrowerRespondedAt = new Date();
      req.borrowerNote = note;
      await m.save(InformationRequest, req);
      await recordHistory(m, id, ApplicationStatus.INFO_REQUESTED, ApplicationStatus.INFO_REQUESTED, user, 'Borrower responded');
    });
    return this.view(id);
  }

  /** Every document must exist, be unattached and be uploaded by this borrower. */
  private async checkOwnedDocuments(documentIds: string[], user: AuthUser): Promise<void> {
    if (!documentIds.length) return;
    const docs = await this.ds.getRepository(DocumentFile).findBy({ id: In(documentIds) });
    const byId = new Map(docs.map((d) => [d.id, d]));
    const errors: string[] = [];
    for (const docId of documentIds) {
      const d = byId.get(docId);
      if (!d) errors.push(`Document ${docId} was not found.`);
      else if (d.applicationId) errors.push(`Document ${docId} is already attached to an application.`);
      else if (d.uploadedByApplicantId !== user.id) errors.push(`Document ${docId} was uploaded by someone else.`);
    }
    if (errors.length) throw new UnprocessableProblem('The documents are not acceptable.', errors);
  }
}

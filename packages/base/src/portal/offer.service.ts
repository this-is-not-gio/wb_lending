import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { ESign, ServiceUnavailableError } from '@wb-lending/contracts';
import { AuthUser, ProblemException, UnprocessableProblem } from '@wb-lending/core';
import { CallRecorder } from '../admin/call-recorder';
import { Application, ApplicationStatus } from '../application/application.entity';
import { transition } from '../application/transition';
import { callWithTimeout } from '../booking/simulators/simulators';
import { Applicant } from '../catalog/applicant.entity';
import { DecisionRecord } from '../decisioning/decision-record.entity';
import { toBorrowerStatus } from './borrower-status';
import { DISCLOSURE_TEXT, hashAgreement, renderAgreement, TERMS_VERSION } from './agreement';
import { offerTermsOf } from './offer-terms';
import { ESIGN } from './esign.simulator';
import { PortalAccessService } from './portal-access.service';
import { SignatureCertificate } from './portal.entities';
import { PortalService } from './portal.service';

/** Offer acceptance, the agreement and e-signing (loan-offer spec). Every status change goes through transition(). */
@Injectable()
export class OfferService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly access: PortalAccessService,
    private readonly portal: PortalService,
    private readonly recorder: CallRecorder,
    @Inject(ESIGN) private readonly esign: ESign,
  ) {}

  /** APPROVED -> OFFER_SENT. An approver releases the approved offer to the borrower; the case is then held until the borrower acts. */
  async send(id: string, user: AuthUser) {
    await this.ds.transaction(async (m) => {
      const app = await this.lock(m, id);
      if (app.status !== ApplicationStatus.APPROVED) {
        throw new ConflictException(`The offer cannot be sent right now (the case is ${app.status}).`);
      }
      await transition(m, app, ApplicationStatus.OFFER_SENT, user, 'Offer sent');
    });
    return { id, status: ApplicationStatus.OFFER_SENT };
  }

  /** OFFER_SENT -> OFFER_ACCEPTED. */
  async accept(id: string, user: AuthUser) {
    await this.access.loadOwned(id, user);
    await this.ds.transaction(async (m) => {
      const app = await this.lock(m, id);
      this.assertStatus(app, ApplicationStatus.OFFER_SENT, 'accept');
      await transition(m, app, ApplicationStatus.OFFER_ACCEPTED, user, 'Offer accepted');
    });
    return this.portal.view(id);
  }

  /** OFFER_SENT -> OFFER_DECLINED (terminal), with an optional reason. */
  async decline(id: string, reason: string | undefined, user: AuthUser) {
    await this.access.loadOwned(id, user);
    await this.ds.transaction(async (m) => {
      const app = await this.lock(m, id);
      this.assertStatus(app, ApplicationStatus.OFFER_SENT, 'decline');
      app.offerDeclineReason = reason?.trim() || null;
      await transition(m, app, ApplicationStatus.OFFER_DECLINED, user, 'Offer declined');
    });
    return this.portal.view(id);
  }

  /** The agreement text, its content hash and the disclosure statement, on an accepted (or signed) case. */
  async agreement(id: string, user: AuthUser) {
    const app = await this.access.loadOwned(id, user);
    if (app.status !== ApplicationStatus.OFFER_ACCEPTED && app.status !== ApplicationStatus.SIGNED) {
      throw new ConflictException('The agreement is available once the offer is accepted.');
    }
    const { html, documentHash } = await this.render(app);
    return { html, documentHash, disclosure: DISCLOSURE_TEXT, termsVersion: TERMS_VERSION };
  }

  /**
   * OFFER_ACCEPTED -> SIGNED. The e-sign call runs outside any DB transaction; the certificate and the status change
   * commit together afterwards. Outage or timeout: 503, nothing stored, so the same key can be retried.
   */
  async sign(id: string, acknowledgeDisclosure: boolean, user: AuthUser) {
    const app = await this.access.loadOwned(id, user);
    if (acknowledgeDisclosure !== true) {
      throw new UnprocessableProblem('The disclosure must be acknowledged before signing.', ['acknowledgeDisclosure must be true']);
    }
    this.assertStatus(app, ApplicationStatus.OFFER_ACCEPTED, 'sign');
    const { documentHash } = await this.render(app);

    const signed = await this.recorder
      .record({ service: 'e-sign', operation: 'sign', applicationId: id }, () =>
        callWithTimeout('E-signature', () => this.esign.sign({ envelopeRef: app.reference, signerName: user.name, documentHash })),
      )
      .catch((e) => {
        if (e instanceof ServiceUnavailableError) {
          throw new ProblemException(503, '/problems/service-unavailable', 'E-signature is unavailable. Please try again later.', {
            title: 'Service unavailable',
          });
        }
        throw e;
      });

    await this.ds.transaction(async (m) => {
      const locked = await this.lock(m, id);
      this.assertStatus(locked, ApplicationStatus.OFFER_ACCEPTED, 'sign');
      await m.insert(SignatureCertificate, {
        applicationId: id,
        envelopeId: signed.envelopeId,
        signerApplicantId: user.id,
        signerName: user.name,
        signedAt: new Date(signed.signedAt),
        documentHash,
        termsVersion: TERMS_VERSION,
        channel: 'PORTAL',
      });
      await transition(m, locked, ApplicationStatus.SIGNED, user, 'Agreement signed');
    });
    return this.portal.view(id);
  }

  private async render(app: Application): Promise<{ html: string; documentHash: string }> {
    const [applicant, decision, product] = await Promise.all([
      this.ds.getRepository(Applicant).findOneByOrFail({ id: app.applicantId }),
      this.ds.getRepository(DecisionRecord).findOneBy({ applicationId: app.id }),
      this.ds.query('SELECT name FROM product WHERE id = $1', [app.productId]) as Promise<{ name: string }[]>,
    ]);
    const terms = offerTermsOf(app, decision);
    if (!terms) throw new UnprocessableProblem('This case has no approved terms.');
    const html = renderAgreement({ reference: app.reference, borrowerName: applicant.fullName, productName: product[0]?.name ?? 'Loan', terms });
    return { html, documentHash: hashAgreement(html) };
  }

  private assertStatus(app: Application, expected: ApplicationStatus, action: string): void {
    if (app.status !== expected) {
      throw new ConflictException(`You cannot ${action} this application right now (${toBorrowerStatus(app.status).label}).`);
    }
  }

  private async lock(m: EntityManager, id: string): Promise<Application> {
    const app = await m.findOne(Application, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!app) throw new NotFoundException(`Application ${id} was not found.`);
    return app;
  }
}

import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In } from 'typeorm';
import { CoreBanking, Disbursement, ServiceUnavailableError } from '@wb-lending/contracts';
import { AuthUser, ProblemException, UnprocessableProblem } from '@wb-lending/core';
import { Application, ApplicationStatus } from '../application/application.entity';
import { ApplicationService, approvedTerms } from '../application/application.service';
import { recordHistory, transition } from '../application/transition';
import { Product } from '../catalog/product.entity';
import { DocumentFile } from '../documents/document.entity';
import { DecisionRecord } from '../decisioning/decision-record.entity';
import { assertMakerChecker, MakerCheckerError } from '../review/authority/authority';
import { DisbursementRecord, BookingRequest, InstallmentRow, LoanAccount } from './booking.entities';
import { CheckBookingDto } from './booking.dto';
import { bookingChecklist } from './booking-checklist';
import { BookingWorkspace, loadBookingWorkspace } from './booking-workspace';
import { addMonths, buildSchedule, price, type PricingGrade } from './schedule/pricing';
import { CallRecorder } from '../admin/call-recorder';
import { callWithTimeout, CORE_BANKING, DISBURSEMENT } from './simulators/simulators';
import { insertCheck, sanctionsMatchProblem } from '../screening/screening-checks';
import { ScreeningService } from '../screening/screening.service';

/** A confirm attempt with a marker younger than this is still considered running (design D5). */
export const ATTEMPT_STALE_SECONDS = 30;

/** Today's date in Asia/Manila as YYYY-MM-DD. */
export function manilaToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

const OPEN = ['PENDING', 'CONFIRMING'] as const;

@Injectable()
export class BookingService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly applications: ApplicationService,
    @Inject(CORE_BANKING) private readonly core: CoreBanking,
    @Inject(DISBURSEMENT) private readonly payout: Disbursement,
    private readonly recorder: CallRecorder,
    private readonly screening: ScreeningService,
  ) {}

  /** Loan ops (maker) prepares booking on a SIGNED case: the borrower accepted and signed first (borrower-portal D10). */
  async prepare(id: string, actor: AuthUser) {
    await this.ds.transaction(async (m) => {
      const app = await this.lock(m, id);
      if (app.status !== ApplicationStatus.SIGNED) {
        throw new ConflictException(`Booking can be prepared on a SIGNED case; this one is ${app.status}.`);
      }
      const open = await m.findOne(BookingRequest, { where: { applicationId: id, status: In([...OPEN]) } });
      if (open) throw new ConflictException('This case already has an open booking request.');
      const decision = await m.findOneBy(DecisionRecord, { applicationId: id });
      const terms = approvedTerms(app, decision);
      // The backend enforces the preparer-side checklist; the UI only mirrors it (design D2).
      const product = await m.findOneByOrFail(Product, { id: app.productId });
      const documents = await m.find(DocumentFile, { where: { applicationId: id } });
      const checklist = bookingChecklist({
        status: app.status,
        approvedTerms: terms,
        decision,
        requiredDocuments: product.requiredDocuments ?? [],
        documents,
        bookingRequest: null,
        viewerId: actor.id,
      });
      if (!checklist.readyToPrepare) {
        const failed = checklist.items.filter((i) => !i.passed).map((i) => `${i.label}: ${i.detail}`);
        throw new UnprocessableProblem('Booking checklist incomplete.', failed);
      }
      if (!terms) throw new UnprocessableProblem('This case has no approved terms to book.');
      const p = price(terms.amount, terms.tenorMonths, terms.grade);
      await m.save(
        m.create(BookingRequest, {
          applicationId: id,
          preparedBy: actor.id,
          amountCentavos: p.principalCentavos,
          tenorMonths: p.tenorMonths,
          grade: p.grade,
          monthlyRateBps: p.monthlyRateBps,
          totalInterestCentavos: p.totalInterestCentavos,
          processingFeeCentavos: p.processingFeeCentavos,
          totalRepayableCentavos: p.totalRepayableCentavos,
          firstDueDate: addMonths(manilaToday(), 1),
          status: 'PENDING',
          lastError: null,
          attemptStartedAt: null,
          checkedBy: null,
          rejectNote: null,
        }),
      );
      await transition(m, app, ApplicationStatus.PENDING_CHECKER, actor, 'Booking prepared');
    });
    return this.applications.get(id, actor);
  }

  /** Lists for the booking, exceptions and disbursements screens, with counts and reconciliation (design D4). */
  workspace(): Promise<BookingWorkspace> {
    return loadBookingWorkspace(this.ds, manilaToday());
  }

  /** Supervisor (checker) confirms or rejects a pending booking (design D1, D3, D5). */
  async check(id: string, dto: CheckBookingDto, actor: AuthUser) {
    return dto.action === 'REJECT' ? this.reject(id, dto, actor) : this.confirm(id, actor);
  }

  private async reject(id: string, dto: CheckBookingDto, actor: AuthUser) {
    const note = dto.note?.trim() || null;
    if (!note) throw new UnprocessableProblem('A rejection needs a note.', ['note is required to reject a booking']);
    await this.ds.transaction(async (m) => {
      const app = await this.lock(m, id);
      const req = await this.openRequest(m, app);
      this.assertChecker(req, actor);
      if (req.status !== 'PENDING') throw this.inProgress('A confirm has started or failed; the booking can only be retried, not rejected.');
      req.status = 'REJECTED';
      req.checkedBy = actor.id;
      req.rejectNote = note;
      await m.save(BookingRequest, req);
      // Back to SIGNED: the borrower's signature stands, loan ops prepares again.
      await transition(m, app, ApplicationStatus.SIGNED, actor, 'Booking rejected');
    });
    return this.applications.get(id, actor);
  }

  private async confirm(id: string, actor: AuthUser) {
    // Step 1: claim the attempt (committed before any external call).
    const req = await this.ds.transaction(async (m) => {
      const app = await this.lock(m, id);
      const r = await this.openRequest(m, app);
      this.assertChecker(r, actor);
      if (r.attemptStartedAt && Date.now() - r.attemptStartedAt.getTime() < ATTEMPT_STALE_SECONDS * 1000) {
        throw this.inProgress('Another confirm attempt for this booking is running.');
      }
      r.status = 'CONFIRMING';
      r.attemptStartedAt = new Date();
      return m.save(BookingRequest, r);
    });

    const app = await this.ds.getRepository(Application).findOneByOrFail({ id });
    let account: LoanAccount | null = await this.ds.getRepository(LoanAccount).findOneBy({ applicationId: id });
    try {
      // Step 1b: screen again before any money moves (CMP-005, screening-simulator design 11), on every attempt.
      await this.screenBeforeDisbursement(app, actor);

      if (!account) {
        // Step 2: open the account (keyed by the application reference, so a repeat returns the same one).
        const pricing = price(req.amountCentavos, req.tenorMonths, req.grade as PricingGrade);
        const schedule = buildSchedule(pricing, req.firstDueDate);
        const sum = schedule.reduce((s, i) => s + i.totalCentavos, 0);
        if (sum !== req.totalRepayableCentavos) {
          throw new Error(`Schedule total ${sum} does not equal total repayable ${req.totalRepayableCentavos}`);
        }
        const { accountNumber } = await this.recorder.record({ service: 'core-banking', operation: 'open-account', applicationId: id }, () =>
          callWithTimeout('Core banking', () =>
            this.core.openAccount({ applicationRef: app.reference, principalCentavos: req.amountCentavos, schedule }),
          ),
        ).catch((e) => {
          throw this.unavailable(e, 'core banking unavailable');
        });
        // Step 3: persist the account and its schedule (once per application).
        account = await this.ds.transaction(async (m) => {
          const rows: { id: string }[] = await m.query(
            `INSERT INTO loan_account (application_id, booking_request_id, account_number, principal_centavos, tenor_months, grade,
               monthly_rate_bps, total_interest_centavos, processing_fee_centavos, total_repayable_centavos, first_due_date)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
             ON CONFLICT (application_id) DO NOTHING RETURNING id`,
            [
              id, req.id, accountNumber, req.amountCentavos, req.tenorMonths, req.grade, req.monthlyRateBps,
              req.totalInterestCentavos, req.processingFeeCentavos, req.totalRepayableCentavos, req.firstDueDate,
            ],
          );
          if (rows.length) {
            await m.insert(
              InstallmentRow,
              schedule.map((i) => ({
                loanAccountId: rows[0].id,
                number: i.number,
                dueDate: i.dueDate,
                principalCentavos: i.principalCentavos,
                interestCentavos: i.interestCentavos,
                totalCentavos: i.totalCentavos,
              })),
            );
          }
          return m.findOneByOrFail(LoanAccount, { applicationId: id });
        });
      }

      // Step 4: disburse the net amount (keyed by account number).
      const net = req.amountCentavos - req.processingFeeCentavos;
      const { reference } = await this.recorder.record({ service: 'disbursement', operation: 'pay', applicationId: id }, () =>
        callWithTimeout('Disbursement', () =>
          this.payout.pay({ loanAccountNumber: account!.accountNumber, netAmountCentavos: net }),
        ),
      ).catch((e) => {
        throw this.unavailable(e, 'disbursement unavailable');
      });

      // Step 5: record the disbursement and finish.
      await this.ds.transaction(async (m) => {
        const locked = await this.lock(m, id);
        if (locked.status !== ApplicationStatus.PENDING_CHECKER) {
          throw new ProblemException(409, '/problems/invalid-status', `The case is ${locked.status}, not PENDING_CHECKER.`, {
            title: 'Invalid status',
          });
        }
        await m.query(
          `INSERT INTO disbursement (loan_account_id, reference, amount_centavos) VALUES ($1,$2,$3)
           ON CONFLICT (loan_account_id) DO NOTHING`,
          [account!.id, reference, net],
        );
        await m.update(BookingRequest, { id: req.id }, {
          status: 'COMPLETED',
          checkedBy: actor.id,
          lastError: null,
          attemptStartedAt: null,
        });
        await transition(m, locked, ApplicationStatus.DISBURSED, actor, 'Loan booked and disbursed');
      });
    } catch (e) {
      if (e instanceof ServiceUnavailableError) {
        const reason = e.message;
        await this.ds.transaction(async (m) => {
          await m.update(BookingRequest, { id: req.id }, { lastError: reason, attemptStartedAt: null });
          await recordHistory(
            m, id, ApplicationStatus.PENDING_CHECKER, ApplicationStatus.PENDING_CHECKER, actor, `Booking failed: ${reason}`,
          );
        });
        throw new ProblemException(503, '/problems/service-unavailable', `Booking failed: ${reason}.`, {
          title: 'Service unavailable',
          hint: 'Retry the confirm; completed steps are not repeated.',
        });
      }
      // Unexpected error: release the attempt marker so the checker can retry at once.
      await this.ds.getRepository(BookingRequest).update({ id: req.id }, { attemptStartedAt: null });
      throw e;
    }
    return this.applications.get(id, actor);
  }

  /** Stores a PRE_DISBURSEMENT check; unavailable -> retryable ServiceUnavailableError, match -> 422 with a history row. */
  private async screenBeforeDisbursement(app: Application, actor: AuthUser): Promise<void> {
    const result = await this.screening.screen(app.applicantId, app.id);
    await this.ds.transaction(async (m) => {
      await insertCheck(m, app.id, 'PRE_DISBURSEMENT', result, actor);
      if (result.status === 'OK' && result.match) {
        await recordHistory(
          m, app.id, ApplicationStatus.PENDING_CHECKER, ApplicationStatus.PENDING_CHECKER, actor,
          'Booking stopped: sanctions match before disbursement',
        );
      }
    });
    if (result.status === 'UNAVAILABLE') throw new ServiceUnavailableError('AML screening unavailable', result.kind);
    if (result.match) throw sanctionsMatchProblem('AML screening before disbursement returned a sanctions match. No account was opened and no money moved.');
  }

  private unavailable(e: unknown, reason: string): unknown {
    return e instanceof ServiceUnavailableError ? new ServiceUnavailableError(reason) : e;
  }

  private inProgress(detail: string) {
    return new ProblemException(409, '/problems/booking-in-progress', detail, { title: 'Booking in progress' });
  }

  private assertChecker(req: BookingRequest, actor: AuthUser) {
    try {
      assertMakerChecker(req.preparedBy, actor.id);
    } catch (e) {
      if (e instanceof MakerCheckerError) {
        throw new ProblemException(403, '/problems/maker-checker', e.message, { title: 'Maker-checker violation' });
      }
      throw e;
    }
  }

  /** The case must be PENDING_CHECKER with an open request; locks the request row. */
  private async openRequest(m: EntityManager, app: Application): Promise<BookingRequest> {
    if (app.status !== ApplicationStatus.PENDING_CHECKER) {
      throw new ConflictException(`A booking check needs a PENDING_CHECKER case; this one is ${app.status}.`);
    }
    const req = await m.findOne(BookingRequest, {
      where: { applicationId: app.id, status: In([...OPEN]) },
      lock: { mode: 'pessimistic_write' },
    });
    if (!req) throw new ConflictException('There is no open booking request for this case.');
    return req;
  }

  private async lock(m: EntityManager, id: string): Promise<Application> {
    const app = await m.findOne(Application, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!app) throw new NotFoundException(`Application ${id} was not found.`);
    return app;
  }
}

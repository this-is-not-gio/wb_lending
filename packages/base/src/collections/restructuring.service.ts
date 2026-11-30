import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { CoreBanking, ServiceUnavailableError } from '@wb-lending/contracts';
import { AuthUser, ProblemException, Role } from '@wb-lending/core';
import { recordHistory } from '../application/transition';
import { liveInstallmentsOf } from '../booking/installments';
import { InstallmentRow } from '../booking/booking.entities';
import { callWithTimeout, CORE_BANKING } from '../booking/simulators/simulators';
import type { Grade } from '../decisioning/engine/types';
import { assertMakerChecker, canApprove, MakerCheckerError } from '../review/authority/authority';
import { Staff } from '../staff/staff.entity';
import { BusinessClock } from './business-clock';
import { dpd, outstandingPrincipalCentavos } from './dpd';
import { RestructureRequest } from './restructure-request.entity';
import {
  CreateRestructureBody, ProposeBody, RejectBody, RestructureStatus, RestructureView, restructureSchedule, toCoreSchedule,
} from './restructure-rules';
import { loadRestructureViews } from './restructure-view';
import { assertNotWrittenOff } from './write-off-view';

interface LockedLoan {
  id: string;
  application_id: string;
  account_number: string;
  grade: string;
}

/**
 * Loan restructuring (LND-CLX-005): borrower or collector request, collector proposal, maker-checker approval within the
 * approver's authority, and idempotent booking of the new schedule in core banking (restructuring design D1-D7).
 * Every transition is a guarded `UPDATE ... WHERE status = <expected>` and writes an activity_history row.
 */
@Injectable()
export class RestructuringService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly clock: BusinessClock,
    @Inject(CORE_BANKING) private readonly core: CoreBanking,
  ) {}

  list(status?: RestructureStatus): Promise<RestructureView[]> {
    return loadRestructureViews(this.ds, { status });
  }

  async get(id: string): Promise<RestructureView> {
    const [view] = await loadRestructureViews(this.ds, { id });
    if (!view) throw new ProblemException(404, '/problems/not-found', 'Restructure request not found');
    return view;
  }

  /** Stands in for the borrower app: a REQUESTED request with source BORROWER (design D7). */
  async simulateBorrowerRequest(loanAccountId: string, actor: AuthUser, reason: string): Promise<RestructureView> {
    const id = await this.ds.transaction(async (m) => {
      const loan = await this.lockLoan(m, loanAccountId);
      await this.assertCanRequest(m, loan);
      const row = await m.save(RestructureRequest, m.create(RestructureRequest, {
        loanAccountId, source: 'BORROWER', reason, status: 'REQUESTED',
      }));
      await recordHistory(m, loan.application_id, null, 'REQUESTED', actor, 'BORROWER_REQUEST_SIMULATED');
      return row.id;
    });
    return this.get(id);
  }

  /** A collector-initiated request, created directly as PROPOSED. */
  async create(loanAccountId: string, actor: AuthUser, body: CreateRestructureBody): Promise<RestructureView> {
    const id = await this.ds.transaction(async (m) => {
      const loan = await this.lockLoan(m, loanAccountId);
      const outstanding = await this.assertCanRequest(m, loan);
      const now = this.clock.now();
      const row = await m.save(RestructureRequest, m.create(RestructureRequest, {
        loanAccountId, source: 'COLLECTOR', reason: body.reason, status: 'PROPOSED', tenorMonths: body.tenorMonths, holiday: body.holiday,
        outstandingPrincipalCentavos: outstanding,
        preview: restructureSchedule(outstanding, body.tenorMonths, body.holiday, this.clock.businessDate()),
        proposedBy: actor.id, proposedAt: now,
      }));
      await recordHistory(m, loan.application_id, null, 'PROPOSED', actor, 'RESTRUCTURE_PROPOSED');
      return row.id;
    });
    return this.get(id);
  }

  /** Collector proposes terms on a REQUESTED request: REQUESTED -> PROPOSED. */
  async propose(id: string, actor: AuthUser, body: ProposeBody): Promise<RestructureView> {
    await this.ds.transaction(async (m) => {
      const req = await this.lockRequest(m, id);
      const loan = await this.lockLoan(m, req.loanAccountId);
      if (req.status !== 'REQUESTED') throw this.invalidTransition(req.status, 'proposed');
      const outstanding = await this.requireDelinquent(m, loan);
      const updated: [unknown[], number] = await m.query(
        `UPDATE restructure_request SET status = 'PROPOSED', tenor_months = $2, holiday = $3, outstanding_principal_centavos = $4,
                preview = $5::jsonb, proposed_by = $6, proposed_at = $7
          WHERE id = $1 AND status = 'REQUESTED' RETURNING id`,
        [id, body.tenorMonths, body.holiday, outstanding,
          JSON.stringify(restructureSchedule(outstanding, body.tenorMonths, body.holiday, this.clock.businessDate())), actor.id, this.clock.now()],
      );
      if (updated[0].length === 0) throw this.invalidTransition(req.status, 'proposed');
      await recordHistory(m, loan.application_id, 'REQUESTED', 'PROPOSED', actor, 'RESTRUCTURE_PROPOSED');
    });
    return this.get(id);
  }

  /**
   * Approve and book. Checks run maker-checker, role, status, authority (design D2). The request is committed as
   * APPROVED first, then core banking is called outside any transaction, then the DB step books it (design D5).
   */
  async approve(id: string, actor: AuthUser): Promise<RestructureView> {
    await this.ds.transaction(async (m) => {
      const req = await this.lockRequest(m, id);
      const loan = await this.lockLoan(m, req.loanAccountId);
      if (req.proposedBy) {
        try {
          assertMakerChecker(req.proposedBy, actor.id);
        } catch (e) {
          if (e instanceof MakerCheckerError) {
            throw new ProblemException(403, '/problems/same-maker-checker', 'The proposer of a restructure cannot approve it.', {
              reason: 'SAME_MAKER_CHECKER', title: 'Maker-checker violation',
            });
          }
          throw e;
        }
      }
      if (actor.role !== Role.APPROVER) {
        throw new ProblemException(403, '/problems/not-approver', 'Only an approver can approve a restructure.', { reason: 'NOT_APPROVER', title: 'Not an approver' });
      }
      if (req.status !== 'PROPOSED') throw this.invalidTransition(req.status, 'approved');
      const staff = await m.findOneByOrFail(Staff, { id: actor.id });
      const verdict = canApprove(
        { id: staff.id, role: staff.role, approvalLimitCentavos: staff.approvalLimitCentavos, allowedGrades: staff.allowedGrades as Grade[] },
        req.outstandingPrincipalCentavos ?? 0,
        loan.grade as Grade,
      );
      if (!verdict.allowed) {
        throw new ProblemException(403, '/problems/authority-breach', breachDetail(verdict.reason), {
          reason: verdict.reason, hint: verdict.hint, title: 'Approval authority breach',
        });
      }
      // Drift is refused here, while the request is still PROPOSED (so it can be rejected and proposed again).
      await this.assertNotStale(m, req);
      const updated: [unknown[], number] = await m.query(
        `UPDATE restructure_request SET status = 'APPROVED', approved_by = $2, approved_at = $3
          WHERE id = $1 AND status = 'PROPOSED' RETURNING id`,
        [id, actor.id, this.clock.now()],
      );
      if (updated[0].length === 0) throw this.invalidTransition(req.status, 'approved');
      await recordHistory(m, loan.application_id, 'PROPOSED', 'APPROVED', actor, 'RESTRUCTURE_APPROVED');
    });
    return this.bookApproved(id, actor);
  }

  /** Retries the booking of an APPROVED request (for example after a core outage). */
  async book(id: string, actor: AuthUser): Promise<RestructureView> {
    const [req] = await this.ds.getRepository(RestructureRequest).findBy({ id });
    if (!req) throw new ProblemException(404, '/problems/not-found', 'Restructure request not found');
    if (req.status !== 'APPROVED') throw this.invalidTransition(req.status, 'booked');
    return this.bookApproved(id, actor);
  }

  /** Approver rejects a REQUESTED or PROPOSED request. */
  async reject(id: string, actor: AuthUser, body: RejectBody): Promise<RestructureView> {
    await this.ds.transaction(async (m) => {
      const req = await this.lockRequest(m, id);
      const loan = await this.lockLoan(m, req.loanAccountId);
      if (req.status !== 'REQUESTED' && req.status !== 'PROPOSED') throw this.invalidTransition(req.status, 'rejected');
      const updated: [unknown[], number] = await m.query(
        `UPDATE restructure_request SET status = 'REJECTED', rejected_by = $2, rejected_reason = $3, rejected_at = $4
          WHERE id = $1 AND status IN ('REQUESTED', 'PROPOSED') RETURNING id`,
        [id, actor.id, body.reason, this.clock.now()],
      );
      if (updated[0].length === 0) throw this.invalidTransition(req.status, 'rejected');
      await recordHistory(m, loan.application_id, req.status, 'REJECTED', actor, 'RESTRUCTURE_REJECTED');
    });
    return this.get(id);
  }

  /**
   * Core first, then the DB (design D5). Core is idempotent per request id, so a retry after core succeeded but the DB
   * step failed gets the same confirmation, and the DB step is applied once (guarded by `status = 'APPROVED'`).
   */
  private async bookApproved(id: string, actor: AuthUser): Promise<RestructureView> {
    const req = await this.ds.getRepository(RestructureRequest).findOneByOrFail({ id });
    const loanRows: { account_number: string }[] = await this.ds.query(
      'SELECT account_number FROM loan_account WHERE id = $1', [req.loanAccountId],
    );
    const accountNumber = loanRows[0].account_number;
    await this.assertNotStale(this.ds, req);
    const base = await this.nextInstallmentNumber(this.ds, req.loanAccountId);
    try {
      await callWithTimeout('Core banking', () =>
        this.core.restructureAccount({ accountNumber, restructureRef: req.id, schedule: toCoreSchedule(req.preview ?? [], base) }),
      );
    } catch (e) {
      if (e instanceof ServiceUnavailableError) {
        throw new ProblemException(503, '/problems/core-unavailable', `Core banking is unavailable (${e.message}). The restructure is approved but not booked.`, {
          title: 'Core banking unavailable', hint: 'Retry the booking.',
        });
      }
      throw e;
    }
    await this.ds.transaction(async (m) => {
      const locked = await this.lockRequest(m, id);
      const loan = await this.lockLoan(m, locked.loanAccountId);
      if (locked.status === 'BOOKED') return; // another attempt finished it; converge
      if (locked.status !== 'APPROVED') throw this.invalidTransition(locked.status, 'booked');
      await this.assertNotStale(m, locked);
      const start = await this.nextInstallmentNumber(m, locked.loanAccountId);
      await m.query(
        `UPDATE installment SET superseded_by = $2
          WHERE loan_account_id = $1 AND superseded_by IS NULL AND paid_centavos < total_centavos`,
        [locked.loanAccountId, id],
      );
      await m.insert(InstallmentRow, toCoreSchedule(locked.preview ?? [], start).map((i) => ({
        loanAccountId: locked.loanAccountId, number: i.number, dueDate: i.dueDate, principalCentavos: i.principalCentavos,
        interestCentavos: i.interestCentavos, totalCentavos: i.totalCentavos, supersededBy: null,
      })));
      const updated: [unknown[], number] = await m.query(
        `UPDATE restructure_request SET status = 'BOOKED', booked_at = $2 WHERE id = $1 AND status = 'APPROVED' RETURNING id`,
        [id, this.clock.now()],
      );
      if (updated[0].length === 0) throw this.invalidTransition(locked.status, 'booked');
      await recordHistory(m, loan.application_id, 'APPROVED', 'BOOKED', actor, 'RESTRUCTURE_BOOKED');
    });
    return this.get(id);
  }

  /** Guards against silent drift: the outstanding principal must still equal the one the approver authorised. */
  private async assertNotStale(m: Pick<EntityManager, 'getRepository'>, req: RestructureRequest): Promise<void> {
    const now = outstandingPrincipalCentavos(await liveInstallmentsOf(m, req.loanAccountId));
    if (now !== req.outstandingPrincipalCentavos) {
      throw new ProblemException(409, '/problems/restructure-stale', 'The loan changed after the terms were proposed. Reject this request and propose again.', {
        title: 'Restructure is stale',
      });
    }
  }

  /** New installments continue after the highest number ever used on the loan, superseded ones included. */
  private async nextInstallmentNumber(m: Pick<EntityManager, 'query'>, loanAccountId: string): Promise<number> {
    const rows: { max: number | null }[] = await m.query('SELECT max(number)::int AS max FROM installment WHERE loan_account_id = $1', [loanAccountId]);
    return (rows[0].max ?? 0) + 1;
  }

  /** The loan must be delinquent and have no active request. Returns its outstanding principal. */
  private async assertCanRequest(m: EntityManager, loan: LockedLoan): Promise<number> {
    await assertNotWrittenOff(m, loan.id);
    const outstanding = await this.requireDelinquent(m, loan);
    const active: unknown[] = await m.query(
      `SELECT 1 FROM restructure_request WHERE loan_account_id = $1 AND status IN ('REQUESTED', 'PROPOSED', 'APPROVED')`, [loan.id],
    );
    if (active.length > 0) {
      throw new ProblemException(422, '/problems/restructure-open', 'This loan already has an active restructure request.', {
        reason: 'RESTRUCTURE_OPEN', title: 'Open restructure request exists',
      });
    }
    return outstanding;
  }

  private async requireDelinquent(m: EntityManager, loan: LockedLoan): Promise<number> {
    const schedule = await liveInstallmentsOf(m, loan.id);
    if (dpd(schedule, this.clock.businessDate()) <= 0) {
      throw new ProblemException(422, '/problems/not-delinquent', 'The loan is current, so it cannot be restructured.', {
        reason: 'NOT_DELINQUENT', title: 'Loan is not delinquent',
      });
    }
    return outstandingPrincipalCentavos(schedule);
  }

  /** Locks the loan row, the same lock as contacts and promises, so concurrent requests and bookings serialise. */
  private async lockLoan(m: EntityManager, id: string): Promise<LockedLoan> {
    const rows: LockedLoan[] = await m.query(
      'SELECT id, application_id, account_number, grade FROM loan_account WHERE id = $1 FOR UPDATE', [id],
    );
    if (rows.length === 0) throw new ProblemException(404, '/problems/not-found', 'Loan account not found');
    return rows[0];
  }

  private async lockRequest(m: EntityManager, id: string): Promise<RestructureRequest> {
    const req = await m.findOne(RestructureRequest, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!req) throw new ProblemException(404, '/problems/not-found', 'Restructure request not found');
    return req;
  }

  private invalidTransition(status: RestructureStatus, verb: string): ProblemException {
    return new ProblemException(409, '/problems/invalid-transition', `A ${status} request cannot be ${verb}.`, {
      reason: 'INVALID_TRANSITION', title: 'Invalid transition',
    });
  }
}

function breachDetail(reason: string): string {
  switch (reason) {
    case 'ABOVE_AUTHORITY':
      return 'The outstanding principal is above your approval authority.';
    case 'GRADE_NOT_ALLOWED':
      return "This loan's risk grade is outside your approval authority.";
    default:
      return 'Only an approver can approve.';
  }
}

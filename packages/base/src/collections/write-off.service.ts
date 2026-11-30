import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { AuthUser, ProblemException, Role } from '@wb-lending/core';
import { recordHistory } from '../application/transition';
import { liveInstallmentsOf } from '../booking/installments';
import type { Grade } from '../decisioning/engine/types';
import { assertMakerChecker, canApprove, MakerCheckerError } from '../review/authority/authority';
import { Staff } from '../staff/staff.entity';
import { BusinessClock } from './business-clock';
import { dpd, outstandingPrincipalCentavos } from './dpd';
import { WriteOffRecovery, WriteOffRequest } from './write-off.entities';
import {
  canRecommend, canWriteOffTransition, RecommendWriteOffBody, RecoveryBody, recoveryAllowed, RejectWriteOffBody, WriteOffStatus, WriteOffView,
} from './write-off-rules';
import { loadWriteOffViews } from './write-off-view';

interface LockedLoan {
  id: string;
  application_id: string;
  grade: string;
}

/**
 * Loan write-off (LND-CLX-008): a collector recommends at 120+ DPD, a different approver writes it off within their
 * authority, and recoveries are recorded afterwards (write-off design D1-D9). Every transition is a guarded
 * `UPDATE ... WHERE status = <expected>` and writes an activity_history row.
 */
@Injectable()
export class WriteOffService {
  constructor(@InjectDataSource() private readonly ds: DataSource, private readonly clock: BusinessClock) {}

  list(status?: WriteOffStatus): Promise<WriteOffView[]> {
    return loadWriteOffViews(this.ds, { status });
  }

  async get(id: string): Promise<WriteOffView> {
    const [view] = await loadWriteOffViews(this.ds, { id });
    if (!view) throw new ProblemException(404, '/problems/not-found', 'Write-off request not found');
    return view;
  }

  /** COLLECTIONS recommends: DPD >= 120, no live request, no active restructure. Amount = outstanding principal. */
  async recommend(loanAccountId: string, actor: AuthUser, body: RecommendWriteOffBody): Promise<WriteOffView> {
    const id = await this.ds.transaction(async (m) => {
      const loan = await this.lockLoan(m, loanAccountId);
      const schedule = await liveInstallmentsOf(m, loan.id);
      if (!canRecommend(dpd(schedule, this.clock.businessDate()))) {
        throw new ProblemException(422, '/problems/not-eligible', 'A write-off can be recommended only at 120 days past due or more.', {
          reason: 'NOT_ELIGIBLE', title: 'Not eligible for write-off',
        });
      }
      const live: unknown[] = await m.query(
        `SELECT 1 FROM write_off_request WHERE loan_account_id = $1 AND status IN ('RECOMMENDED', 'WRITTEN_OFF')`, [loan.id],
      );
      if (live.length > 0) {
        throw new ProblemException(422, '/problems/write-off-open', 'This loan already has a write-off recommendation or is written off.', {
          reason: 'WRITE_OFF_OPEN', title: 'Write-off already open',
        });
      }
      const restructure: unknown[] = await m.query(
        `SELECT 1 FROM restructure_request WHERE loan_account_id = $1 AND status IN ('REQUESTED', 'PROPOSED', 'APPROVED')`, [loan.id],
      );
      if (restructure.length > 0) {
        throw new ProblemException(422, '/problems/restructure-open', 'This loan has an active restructure request. Resolve it before recommending a write-off.', {
          reason: 'RESTRUCTURE_OPEN', title: 'Open restructure request exists',
        });
      }
      const row = await m.save(WriteOffRequest, m.create(WriteOffRequest, {
        loanAccountId, reason: body.reason, status: 'RECOMMENDED', amountCentavos: outstandingPrincipalCentavos(schedule),
        recommendedBy: actor.id, recommendedAt: this.clock.now(),
      }));
      await recordHistory(m, loan.application_id, null, 'RECOMMENDED', actor, 'WRITE_OFF_RECOMMENDED');
      return row.id;
    });
    return this.get(id);
  }

  /** Checks run maker-checker, role, status, authority (design D4). No external call, so no idempotency key. */
  async approve(id: string, actor: AuthUser): Promise<WriteOffView> {
    await this.ds.transaction(async (m) => {
      const req = await this.lockRequest(m, id);
      const loan = await this.lockLoan(m, req.loanAccountId);
      try {
        assertMakerChecker(req.recommendedBy, actor.id);
      } catch (e) {
        if (e instanceof MakerCheckerError) {
          throw new ProblemException(403, '/problems/same-maker-checker', 'The recommender of a write-off cannot approve it.', {
            reason: 'SAME_MAKER_CHECKER', title: 'Maker-checker violation',
          });
        }
        throw e;
      }
      if (actor.role !== Role.APPROVER) {
        throw new ProblemException(403, '/problems/not-approver', 'Only an approver can approve a write-off.', { reason: 'NOT_APPROVER', title: 'Not an approver' });
      }
      if (!canWriteOffTransition(req.status, 'WRITTEN_OFF')) throw this.invalidTransition(req.status, 'approved');
      const staff = await m.findOneByOrFail(Staff, { id: actor.id });
      const verdict = canApprove(
        { id: staff.id, role: staff.role, approvalLimitCentavos: staff.approvalLimitCentavos, allowedGrades: staff.allowedGrades as Grade[] },
        req.amountCentavos,
        loan.grade as Grade,
      );
      if (!verdict.allowed) {
        throw new ProblemException(403, '/problems/authority-breach', breachDetail(verdict.reason), {
          reason: verdict.reason, hint: verdict.hint, title: 'Approval authority breach',
        });
      }
      const updated: [unknown[], number] = await m.query(
        `UPDATE write_off_request SET status = 'WRITTEN_OFF', approved_by = $2, approved_at = $3
          WHERE id = $1 AND status = 'RECOMMENDED' RETURNING id`,
        [id, actor.id, this.clock.now()],
      );
      if (updated[0].length === 0) throw this.invalidTransition(req.status, 'approved');
      await recordHistory(m, loan.application_id, 'RECOMMENDED', 'WRITTEN_OFF', actor, 'WRITE_OFF_APPROVED');
    });
    return this.get(id);
  }

  /** APPROVER rejects a RECOMMENDED request (design D9: no maker-checker check, roles already differ). */
  async reject(id: string, actor: AuthUser, body: RejectWriteOffBody): Promise<WriteOffView> {
    await this.ds.transaction(async (m) => {
      const req = await this.lockRequest(m, id);
      const loan = await this.lockLoan(m, req.loanAccountId);
      if (!canWriteOffTransition(req.status, 'REJECTED')) throw this.invalidTransition(req.status, 'rejected');
      const updated: [unknown[], number] = await m.query(
        `UPDATE write_off_request SET status = 'REJECTED', rejected_by = $2, rejected_reason = $3, rejected_at = $4
          WHERE id = $1 AND status = 'RECOMMENDED' RETURNING id`,
        [id, actor.id, body.reason, this.clock.now()],
      );
      if (updated[0].length === 0) throw this.invalidTransition(req.status, 'rejected');
      await recordHistory(m, loan.application_id, 'RECOMMENDED', 'REJECTED', actor, 'WRITE_OFF_REJECTED');
    });
    return this.get(id);
  }

  /**
   * Records money recovered on a WRITTEN_OFF request. Runs under a lock on the request row, so the cap check cannot race.
   * The controller wraps it in IdempotencyService.run (design D6).
   */
  async recordRecovery(id: string, actor: AuthUser, body: RecoveryBody): Promise<WriteOffView> {
    await this.ds.transaction(async (m) => {
      const req = await this.lockRequest(m, id);
      if (req.status !== 'WRITTEN_OFF') {
        throw new ProblemException(409, '/problems/invalid-transition', `A recovery can be recorded only on a written-off loan; this request is ${req.status}.`, {
          reason: 'INVALID_TRANSITION', title: 'Invalid transition',
        });
      }
      const prior: { amount_centavos: string }[] = await m.query(
        'SELECT amount_centavos FROM write_off_recovery WHERE write_off_request_id = $1', [id],
      );
      if (!recoveryAllowed(req.amountCentavos, prior.map((p) => Number(p.amount_centavos)), body.amountCentavos)) {
        throw new ProblemException(422, '/problems/recovery-exceeds-balance', 'The recovery is more than the amount still unrecovered.', {
          reason: 'RECOVERY_EXCEEDS_BALANCE', title: 'Recovery exceeds balance',
        });
      }
      await m.insert(WriteOffRecovery, {
        writeOffRequestId: id, amountCentavos: body.amountCentavos, receivedOn: body.receivedOn, note: body.note, recordedBy: actor.id,
      });
      const loan: { application_id: string }[] = await m.query('SELECT application_id FROM loan_account WHERE id = $1', [req.loanAccountId]);
      await recordHistory(m, loan[0].application_id, 'WRITTEN_OFF', 'WRITTEN_OFF', actor, 'RECOVERY_RECORDED');
    });
    return this.get(id);
  }

  /** The same loan lock as contacts, promises and restructures, so they serialise with a recommendation. */
  private async lockLoan(m: EntityManager, id: string): Promise<LockedLoan> {
    const rows: LockedLoan[] = await m.query('SELECT id, application_id, grade FROM loan_account WHERE id = $1 FOR UPDATE', [id]);
    if (rows.length === 0) throw new ProblemException(404, '/problems/not-found', 'Loan account not found');
    return rows[0];
  }

  private async lockRequest(m: EntityManager, id: string): Promise<WriteOffRequest> {
    const req = await m.findOne(WriteOffRequest, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!req) throw new ProblemException(404, '/problems/not-found', 'Write-off request not found');
    return req;
  }

  private invalidTransition(status: WriteOffStatus, verb: string): ProblemException {
    return new ProblemException(409, '/problems/invalid-transition', `A ${status} write-off request cannot be ${verb}.`, {
      reason: 'INVALID_TRANSITION', title: 'Invalid transition',
    });
  }
}

function breachDetail(reason: string): string {
  switch (reason) {
    case 'ABOVE_AUTHORITY':
      return 'The write-off amount is above your approval authority.';
    case 'GRADE_NOT_ALLOWED':
      return "This loan's risk grade is outside your approval authority.";
    default:
      return 'Only an approver can approve.';
  }
}

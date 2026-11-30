import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { AuthUser, Grade, ProblemException, UnprocessableProblem } from '@wb-lending/core';
import { Application, ApplicationStatus } from '../application/application.entity';
import { ApplicationService } from '../application/application.service';
import { productLimitErrors } from '../application/product-limits';
import { transition } from '../application/transition';
import { ProductVersion } from '../configuration/product-version.entity';
import { DecisionRecord } from '../decisioning/decision-record.entity';
import { Staff } from '../staff/staff.entity';
import { assertMakerChecker, canApprove } from './authority/authority';
import { assertScreened } from '../screening/screening-checks';
import { isReasonCode } from './reason-codes';
import { ReviewAction } from './review-action.entity';
import { needsCommittee } from './committee/committee-policy';
import { openCommitteeCase } from './committee/committee.service';
import { ApprovalDto, RecommendationDto } from './review.dto';

const COMMITTEE_HINT = 'Route to credit committee.';
const AUTO_COMMITTEE_NOTE = 'Automatic: amount above ₱1,000,000 committee threshold';

@Injectable()
export class ReviewService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly applications: ApplicationService,
  ) {}

  /** Officer recommendation on a REFERRED case (design D1, D2, D7, D8). */
  async recommend(id: string, dto: RecommendationDto, actor: AuthUser) {
    const errors: string[] = [];
    // A referred case's automated outcome is REFER, so every recommendation differs from it and needs a reason.
    if (!dto.reasonCode) errors.push('reasonCode is required');
    else if (!isReasonCode(dto.reasonCode)) errors.push(`reasonCode ${dto.reasonCode} is not a known recommendation reason`);
    else if (dto.reasonCode === 'RR_OTHER' && !dto.note?.trim()) errors.push('note is required when the reason is RR_OTHER');
    const counter = dto.action === 'COUNTER_OFFER';
    if (counter && (dto.amount === undefined || dto.tenorMonths === undefined)) {
      errors.push('amount and tenorMonths are required for a counter-offer');
    }
    if (!counter && (dto.amount !== undefined || dto.tenorMonths !== undefined)) {
      errors.push('amount and tenorMonths apply to COUNTER_OFFER only');
    }
    if (errors.length) throw new UnprocessableProblem('The recommendation is incomplete.', errors);

    const recommendation = await this.ds.transaction(async (m) => {
      const app = await this.lock(m, id);
      if (app.status !== ApplicationStatus.REFERRED) {
        throw new ConflictException(`A recommendation needs a REFERRED case; this one is ${app.status}.`);
      }
      let amount: number | null = null;
      let tenor: number | null = null;
      if (dto.action === 'APPROVE') {
        amount = app.amountCentavos;
        tenor = app.tenorMonths;
      } else if (counter) {
        amount = dto.amount!;
        tenor = dto.tenorMonths!;
        // In-flight applications keep the limits of the version they were created on.
        const product = await m.findOneByOrFail(ProductVersion, { id: app.productVersionId });
        const limitErrors = productLimitErrors(product, amount, tenor);
        if (amount > app.amountCentavos) {
          limitErrors.push(`amount must not exceed the requested ${app.amountCentavos} centavos; a higher amount is a new application`);
        }
        if (limitErrors.length) {
          throw new UnprocessableProblem(`Counter-offer is outside product ${product.productCode} limits.`, limitErrors);
        }
      }
      const saved = await m.save(
        m.create(ReviewAction, {
          applicationId: id,
          kind: 'RECOMMENDATION',
          action: dto.action,
          actorId: actor.id,
          reasonCode: dto.reasonCode,
          note: dto.note?.trim() || null,
          amountCentavos: amount,
          tenorMonths: tenor,
        }),
      );
      // Above the committee threshold no single approver may approve, so the case goes straight to committee
      // (committee-threshold design 3, 4): the recommended amount decides, and a decline has nothing to approve.
      if (amount != null && needsCommittee(amount)) {
        await openCommitteeCase(m, app, { actor, recommenderId: actor.id, reason: 'ABOVE_COMMITTEE_THRESHOLD', note: AUTO_COMMITTEE_NOTE });
      } else {
        await transition(m, app, ApplicationStatus.PENDING_APPROVAL, actor, `Recommended: ${dto.action}`);
      }
      return saved;
    });
    return { ...(await this.applications.get(id, actor)), recommendation };
  }

  /** Approver action on a PENDING_APPROVAL case (design D1, D2, D5, D5b, D6). */
  async act(id: string, dto: ApprovalDto, actor: AuthUser) {
    const note = dto.note?.trim() || null;
    if (dto.action === 'RETURN' && !note) {
      throw new UnprocessableProblem('A return needs a note.', ['note is required to return a case to the officer']);
    }
    await this.ds.transaction(async (m) => {
      const app = await this.lock(m, id);
      if (app.status !== ApplicationStatus.PENDING_APPROVAL) {
        throw new ConflictException(`An approver action needs a PENDING_APPROVAL case; this one is ${app.status}.`);
      }
      const live = await m.findOneOrFail(ReviewAction, {
        where: { applicationId: id, kind: 'RECOMMENDATION' },
        order: { id: 'DESC' },
      });

      if (dto.action === 'RETURN') {
        await this.record(m, id, 'RETURN', actor, note, null, null);
        await transition(m, app, ApplicationStatus.REFERRED, actor, 'Returned to officer');
        return;
      }

      // The preparer can never check their own recommendation, whatever the role (LND-WF-005, LND-CMP-011).
      assertMakerChecker(live.actorId, actor.id);

      if (dto.action === 'DECLINE') {
        await this.record(m, id, 'DECLINE', actor, note, null, null);
        await transition(m, app, ApplicationStatus.DECLINED, actor, 'Declined');
        return;
      }

      if (live.action === 'DECLINE' || live.amountCentavos == null || live.tenorMonths == null) {
        throw new UnprocessableProblem('The officer recommended declining, so there are no terms to approve.', [
          'decline the case or return it to the officer',
        ]);
      }
      // Hold until screened (screening-simulator design 9), before authority so the reason the reviewer sees is the hold.
      await assertScreened(m, id, actor.id);
      const decision = await m.findOneByOrFail(DecisionRecord, { applicationId: id });
      const grade = decision.grade as Grade | null;
      if (!grade) {
        throw this.breach('NO_GRADE', 'This referral has no score or grade, so it cannot be approved here.');
      }
      const staff = await m.findOneByOrFail(Staff, { id: actor.id });
      const verdict = canApprove(
        {
          id: staff.id,
          role: staff.role,
          approvalLimitCentavos: staff.approvalLimitCentavos,
          allowedGrades: staff.allowedGrades as Grade[],
        },
        live.amountCentavos,
        grade,
      );
      if (!verdict.allowed) throw this.breach(verdict.reason, breachDetail(verdict.reason), verdict.hint);

      await this.record(m, id, 'APPROVE', actor, note, live.amountCentavos, live.tenorMonths);
      app.approvedAmountCentavos = live.amountCentavos;
      app.approvedTenorMonths = live.tenorMonths;
      app.approvedGrade = grade;
      await transition(m, app, ApplicationStatus.APPROVED, actor, 'Approved');
    });
    return this.applications.get(id, actor);
  }

  private async lock(m: EntityManager, id: string): Promise<Application> {
    const app = await m.findOne(Application, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!app) throw new NotFoundException(`Application ${id} was not found.`);
    return app;
  }

  private record(
    m: EntityManager,
    applicationId: string,
    action: ReviewAction['action'],
    actor: AuthUser,
    note: string | null,
    amount: number | null,
    tenor: number | null,
  ) {
    return m.save(
      m.create(ReviewAction, {
        applicationId,
        kind: 'APPROVAL',
        action,
        actorId: actor.id,
        reasonCode: null,
        note,
        amountCentavos: amount,
        tenorMonths: tenor,
      }),
    );
  }

  private breach(reason: string, detail: string, hint = COMMITTEE_HINT) {
    return new ProblemException(403, '/problems/authority-breach', detail, { reason, hint, title: 'Approval authority breach' });
  }
}

function breachDetail(reason: string): string {
  switch (reason) {
    case 'ABOVE_COMMITTEE_THRESHOLD':
      return 'Above the ₱1,000,000 committee threshold: no single approver can approve this amount.';
    case 'ABOVE_AUTHORITY':
      return 'Above your approval authority.';
    case 'GRADE_NOT_ALLOWED':
      return 'This risk grade is outside your approval authority.';
    default:
      return 'Only an approver can approve.';
  }
}

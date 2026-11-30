import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In } from 'typeorm';
import { AuthUser, Grade, ProblemException, UnprocessableProblem } from '@wb-lending/core';
import { Application, ApplicationStatus } from '../../application/application.entity';
import { ApplicationService } from '../../application/application.service';
import { recordHistory, transition } from '../../application/transition';
import { DecisionRecord } from '../../decisioning/decision-record.entity';
import { Staff } from '../../staff/staff.entity';
import { assertMakerChecker, canApprove } from '../authority/authority';
import { assertScreened } from '../../screening/screening-checks';
import { ReviewAction } from '../review-action.entity';
import { committeeMinutes, joinConditions } from './committee-minutes';
import { QUORUM, resolve, isApproval, type CommitteeOutcome, type CommitteeVoteType } from './committee-policy';
import { CommitteeCase, CommitteeResolution, CommitteeVote } from './committee.entities';
import { CommitteeVoteDto, RouteToCommitteeDto } from './committee.dto';

/** Grade a no-grade case is priced at when the committee approves it (design 6). */
export const NO_GRADE_PRICING_GRADE = 'E';

const VOTE_ACTION: Record<CommitteeVoteType, string> = {
  APPROVE: 'approve',
  APPROVE_WITH_CONDITIONS: 'approve with conditions',
  DECLINE: 'decline',
};

export const REASON_TEXT: Record<string, string> = {
  ABOVE_COMMITTEE_THRESHOLD: 'above committee threshold',
  ABOVE_AUTHORITY: 'above approval authority',
  GRADE_NOT_ALLOWED: 'grade outside approval authority',
  NO_GRADE: 'no score or grade',
};

/**
 * Opens a committee case and moves the application to PENDING_COMMITTEE, inside the caller's transaction. Shared by
 * manual routing and automatic routing above the threshold (committee-threshold design 3), so the member count and
 * quorum check live in one place. The recommending officer can never vote, so they are not counted as a voter.
 */
export async function openCommitteeCase(
  m: EntityManager,
  app: Application,
  opts: { actor: AuthUser; recommenderId: string; reason: string; note: string },
): Promise<void> {
  const members = await m.find(Staff, { where: { committeeMember: true } });
  const memberCount = members.filter((s) => s.id !== opts.recommenderId).length;
  if (memberCount < QUORUM) {
    throw new ConflictException(`The committee has ${memberCount} eligible members; the quorum is ${QUORUM}.`);
  }
  await m.insert(CommitteeCase, {
    applicationId: app.id,
    routedBy: opts.actor.id,
    reason: opts.reason,
    note: opts.note,
    quorum: QUORUM,
    memberCount,
  });
  await transition(
    m,
    app,
    ApplicationStatus.PENDING_COMMITTEE,
    opts.actor,
    `Routed to credit committee: ${REASON_TEXT[opts.reason] ?? opts.reason}. Note: ${opts.note}`,
  );
}

export interface AgendaRow {
  applicationId: string;
  reference: string;
  applicantName: string;
  amount: number;
  tenorMonths: number;
  score: number | null;
  grade: string | null;
  approvals: number;
  voted: number;
  quorum: number;
  memberCount: number;
  status: string;
  routedAt: Date;
  myVote: CommitteeVoteType | null;
  /** Why the case was routed (code) and its plain-language text, e.g. "above committee threshold". */
  reason: string;
  reasonText: string;
}

@Injectable()
export class CommitteeService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly applications: ApplicationService,
  ) {}

  /** Approver routes a case whose approval is blocked to credit committee (design 1). */
  async route(id: string, dto: RouteToCommitteeDto, actor: AuthUser) {
    const note = dto.note?.trim();
    if (!note) throw new UnprocessableProblem('Routing to committee needs a note.', ['note is required to route a case to committee']);
    await this.ds.transaction(async (m) => {
      const app = await this.lock(m, id);
      if (app.status !== ApplicationStatus.PENDING_APPROVAL) {
        throw new ConflictException(`Routing to committee needs a PENDING_APPROVAL case; this one is ${app.status}.`);
      }
      const live = await this.liveRecommendation(m, id);
      if (live.action === 'DECLINE' || live.amountCentavos == null || live.tenorMonths == null) {
        throw new UnprocessableProblem('The officer recommended declining, so there is nothing to route.', [
          'decline the case or return it to the officer',
        ]);
      }
      const decision = await m.findOneByOrFail(DecisionRecord, { applicationId: id });
      const grade = decision.grade as Grade | null;
      const staff = await m.findOneByOrFail(Staff, { id: actor.id });
      let reason: string;
      if (!grade) {
        reason = 'NO_GRADE';
      } else {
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
        if (verdict.allowed) {
          throw new UnprocessableProblem('This case is within your authority; approve it yourself.', [
            'only a case whose approval is blocked can be routed to committee',
          ]);
        }
        if (verdict.reason === 'NOT_APPROVER') throw new ForbiddenException('Only an approver can route a case to committee.');
        reason = verdict.reason;
      }
      await openCommitteeCase(m, app, { actor, recommenderId: live.actorId, reason, note });
    });
    return this.applications.get(id, actor);
  }

  /** A committee member votes once; the vote that reaches or rules out the quorum resolves the case (design 4, 5). */
  async vote(id: string, dto: CommitteeVoteDto, actor: AuthUser) {
    const conditions = dto.conditions?.trim() || null;
    const note = dto.note?.trim() || null;
    const errors: string[] = [];
    if (dto.vote === 'APPROVE_WITH_CONDITIONS' && !conditions) errors.push('conditions are required to approve with conditions');
    if (dto.vote === 'DECLINE' && !note) errors.push('note is required to decline');
    if (errors.length) throw new UnprocessableProblem('The vote is incomplete.', errors);

    await this.ds.transaction(async (m) => {
      const app = await this.lock(m, id);
      const voter = await m.findOneByOrFail(Staff, { id: actor.id });
      if (!voter.committeeMember) {
        throw new ProblemException(403, '/problems/not-committee-member', 'Only credit committee members can vote.', {
          title: 'Not a committee member',
        });
      }
      if (app.status !== ApplicationStatus.PENDING_COMMITTEE) {
        throw new ConflictException(`A committee vote needs a PENDING_COMMITTEE case; this one is ${app.status}.`);
      }
      const live = await this.liveRecommendation(m, id);
      // The officer who prepared the recommendation can never check it, whatever their committee membership.
      assertMakerChecker(live.actorId, actor.id);
      if (await m.existsBy(CommitteeVote, { applicationId: id, memberId: actor.id })) {
        throw new ConflictException('You have already voted on this case.');
      }
      // Hold until screened (screening-simulator design 9): no approving vote on a held case, nor by whoever cleared it.
      if (isApproval(dto.vote)) await assertScreened(m, id, actor.id);

      await m.insert(CommitteeVote, { applicationId: id, memberId: actor.id, vote: dto.vote, conditions, note });
      await recordHistory(
        m,
        id,
        ApplicationStatus.PENDING_COMMITTEE,
        ApplicationStatus.PENDING_COMMITTEE,
        actor,
        `Committee vote: ${VOTE_ACTION[dto.vote]}`,
      );

      const routed = await m.findOneByOrFail(CommitteeCase, { applicationId: id });
      const votes = await m.find(CommitteeVote, { where: { applicationId: id }, order: { id: 'ASC' } });
      const outcome = resolve({ memberCount: routed.memberCount, quorum: routed.quorum, votes });
      if (outcome) await this.resolveCase(m, app, routed, live, votes, outcome, actor);
    });
    return this.applications.get(id, actor);
  }

  private async resolveCase(
    m: EntityManager,
    app: Application,
    routed: CommitteeCase,
    live: ReviewAction,
    votes: CommitteeVote[],
    outcome: CommitteeOutcome,
    actor: AuthUser,
  ) {
    const decision = await m.findOneByOrFail(DecisionRecord, { applicationId: app.id });
    const applicant = await m.findOneOrFail(Application, { where: { id: app.id }, relations: { applicant: true } });
    const people = await m.findBy(Staff, { id: In([...votes.map((v) => v.memberId), routed.routedBy]) });
    const names = new Map(people.map((p) => [p.id, p.name]));
    const memberVotes = votes.map((v) => ({
      memberName: names.get(v.memberId) ?? v.memberId,
      vote: v.vote,
      conditions: v.conditions,
      note: v.note,
    }));
    const pricingGrade = decision.grade ?? NO_GRADE_PRICING_GRADE;
    const minutes = committeeMinutes({
      reference: app.reference,
      applicantName: applicant.applicant!.fullName,
      decidedAt: new Date(),
      amountCentavos: live.amountCentavos!,
      tenorMonths: live.tenorMonths!,
      decisionGrade: decision.grade,
      pricingGrade,
      routingReason: REASON_TEXT[routed.reason] ?? routed.reason,
      routingNote: routed.note,
      routedBy: names.get(routed.routedBy) ?? routed.routedBy,
      quorum: routed.quorum,
      memberCount: routed.memberCount,
      votes: memberVotes,
      outcome,
    });
    await m.insert(CommitteeResolution, {
      applicationId: app.id,
      outcome,
      conditions: outcome === 'APPROVED' ? joinConditions(memberVotes) : null,
      minutes,
    });
    const approved = outcome === 'APPROVED';
    // Keeps the existing review history readable: the committee outcome is an approval review action by the resolving member.
    await m.insert(ReviewAction, {
      applicationId: app.id,
      kind: 'APPROVAL',
      action: approved ? 'APPROVE' : 'DECLINE',
      actorId: actor.id,
      reasonCode: null,
      note: approved ? `Credit committee: ${votes.filter((v) => isApproval(v.vote)).length} approvals` : 'Credit committee declined',
      amountCentavos: approved ? live.amountCentavos : null,
      tenorMonths: approved ? live.tenorMonths : null,
    });
    if (approved) {
      await assertScreened(m, app.id);
      app.approvedAmountCentavos = live.amountCentavos;
      app.approvedTenorMonths = live.tenorMonths;
      app.approvedGrade = pricingGrade;
      await transition(m, app, ApplicationStatus.APPROVED, actor, `Committee approved: quorum ${routed.quorum} reached`);
    } else {
      await transition(m, app, ApplicationStatus.DECLINED, actor, 'Committee declined');
    }
  }

  /** Committee agenda (design 8): cases waiting and recently resolved, with votes so far. */
  async agenda(actor: AuthUser): Promise<{ waiting: AgendaRow[]; resolved: AgendaRow[] }> {
    const rows: Array<Record<string, unknown>> = await this.ds.query(
      `SELECT a.id AS application_id, a.reference, ap.full_name AS applicant_name, a.amount_centavos, a.tenor_months,
              a.status, d.score, d.grade, cc.quorum, cc.member_count, cc.reason, cc.created_at AS routed_at,
              r.created_at AS resolved_at,
              (SELECT count(*)::int FROM committee_vote v WHERE v.application_id = a.id) AS voted,
              (SELECT count(*)::int FROM committee_vote v WHERE v.application_id = a.id AND v.vote <> 'DECLINE') AS approvals,
              (SELECT v.vote FROM committee_vote v WHERE v.application_id = a.id AND v.member_id = $1) AS my_vote
         FROM committee_case cc
         JOIN application a ON a.id = cc.application_id
         JOIN applicant ap ON ap.id = a.applicant_id
         LEFT JOIN decision_record d ON d.application_id = a.id
         LEFT JOIN committee_resolution r ON r.application_id = a.id`,
      [actor.id],
    );
    const toRow = (r: Record<string, unknown>): AgendaRow => ({
      applicationId: r.application_id as string,
      reference: r.reference as string,
      applicantName: r.applicant_name as string,
      amount: Number(r.amount_centavos),
      tenorMonths: r.tenor_months as number,
      score: (r.score as number | null) ?? null,
      grade: (r.grade as string | null) ?? null,
      approvals: r.approvals as number,
      voted: r.voted as number,
      quorum: r.quorum as number,
      memberCount: r.member_count as number,
      status: r.status as string,
      routedAt: r.routed_at as Date,
      myVote: (r.my_vote as CommitteeVoteType | null) ?? null,
      reason: r.reason as string,
      reasonText: REASON_TEXT[r.reason as string] ?? (r.reason as string),
    });
    const time = (v: unknown) => (v ? new Date(v as string | Date).getTime() : 0);
    const waiting = rows
      .filter((r) => !r.resolved_at)
      .sort((a, b) => time(a.routed_at) - time(b.routed_at))
      .slice(0, 50)
      .map(toRow);
    const resolved = rows
      .filter((r) => r.resolved_at)
      .sort((a, b) => time(b.resolved_at) - time(a.resolved_at))
      .slice(0, 50)
      .map(toRow);
    return { waiting, resolved };
  }

  private async liveRecommendation(m: EntityManager, id: string): Promise<ReviewAction> {
    return m.findOneOrFail(ReviewAction, { where: { applicationId: id, kind: 'RECOMMENDATION' }, order: { id: 'DESC' } });
  }

  private async lock(m: EntityManager, id: string): Promise<Application> {
    const app = await m.findOne(Application, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!app) throw new NotFoundException(`Application ${id} was not found.`);
    return app;
  }
}

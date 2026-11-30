import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { AuthUser, Role, UnprocessableProblem } from '@wb-lending/core';
import { Application, ApplicationStatus } from '../application/application.entity';
import { ApplicationService } from '../application/application.service';
import { recordHistory, transition } from '../application/transition';
import { Staff } from '../staff/staff.entity';
import { ReassignDto, SendInformationRequestDto, WithdrawDto } from './information-request.dto';
import { InformationRequest } from './information-request.entity';

/**
 * Send, complete, withdraw and reassign around an information request on a referred case.
 * Every rule is enforced here (the controller only checks the role). Each change runs in one transaction with the
 * application row locked, so two officers acting at once cannot both succeed (the second gets 409), and each change
 * writes its activity-history row in that same transaction.
 */
@Injectable()
export class InformationRequestService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly applications: ApplicationService,
  ) {}

  /** REFERRED -> INFO_REQUESTED. Items and message are optional, but a request needs at least one of them. */
  async send(id: string, dto: SendInformationRequestDto, actor: AuthUser) {
    const items = (dto.items ?? []).map((i) => ({ label: i.label.trim() }));
    const message = dto.message?.trim() || null;
    const errors: string[] = [];
    if (items.some((i) => !i.label)) errors.push('every item needs a label');
    if (!items.length && !message) errors.push('a request needs at least one item or a message');
    if (errors.length) throw new UnprocessableProblem('The information request is empty.', errors);

    await this.ds.transaction(async (m) => {
      const app = await this.lock(m, id);
      if (app.status !== ApplicationStatus.REFERRED) {
        throw new ConflictException(`An information request needs a REFERRED case; this one is ${app.status}.`);
      }
      await m.save(m.create(InformationRequest, { applicationId: id, items, message, status: 'OPEN', requestedBy: actor.id }));
      await transition(m, app, ApplicationStatus.INFO_REQUESTED, actor, 'Information requested');
    });
    return this.applications.get(id, actor);
  }

  /** INFO_REQUESTED -> REFERRED. A staff-recorded simulation: no note, and nothing checks that any item arrived. */
  async complete(id: string, actor: AuthUser) {
    await this.ds.transaction(async (m) => {
      const app = await this.lock(m, id);
      if (app.status !== ApplicationStatus.INFO_REQUESTED) {
        throw new ConflictException(`Nothing is outstanding: only an INFO_REQUESTED case has an open request; this one is ${app.status}.`);
      }
      await this.closeOpen(m, id, 'COMPLIED', actor);
      await transition(m, app, ApplicationStatus.REFERRED, actor, 'Borrower marked as complied');
    });
    return this.applications.get(id, actor);
  }

  /** REFERRED or INFO_REQUESTED -> WITHDRAWN (terminal). Closes any open request. Never allowed after approval. */
  async withdraw(id: string, dto: WithdrawDto, actor: AuthUser) {
    const note = dto.note?.trim() || null;
    await this.ds.transaction(async (m) => {
      const app = await this.lock(m, id);
      if (app.status !== ApplicationStatus.REFERRED && app.status !== ApplicationStatus.INFO_REQUESTED) {
        throw new ConflictException(`Only a REFERRED or INFO_REQUESTED case can be withdrawn; this one is ${app.status}.`);
      }
      await this.closeOpen(m, id, 'WITHDRAWN', actor);
      await transition(m, app, ApplicationStatus.WITHDRAWN, actor, note ? `Application withdrawn: ${note}` : 'Application withdrawn');
    });
    return this.applications.get(id, actor);
  }

  /** Sets the informational assignee. The status does not change and nothing is locked to the new officer. */
  async reassign(id: string, dto: ReassignDto, actor: AuthUser) {
    await this.ds.transaction(async (m) => {
      const app = await this.lock(m, id);
      if (app.status !== ApplicationStatus.REFERRED && app.status !== ApplicationStatus.INFO_REQUESTED) {
        throw new ConflictException(`Only a REFERRED or INFO_REQUESTED case can be reassigned; this one is ${app.status}.`);
      }
      const target = await m.findOneBy(Staff, { id: dto.officerId });
      if (!target) throw new UnprocessableProblem('The new assignee is not acceptable.', ['officerId does not match a known user']);
      if (target.role !== Role.LOAN_OFFICER) {
        throw new UnprocessableProblem('The new assignee is not acceptable.', ['officerId must be a loan officer']);
      }
      if (target.id === app.assignedOfficerId) {
        throw new UnprocessableProblem('The new assignee is not acceptable.', ['officerId is already the assigned officer']);
      }
      const previous = app.assignedOfficerId ? await m.findOneBy(Staff, { id: app.assignedOfficerId }) : null;
      app.assignedOfficerId = target.id;
      await m.save(Application, app);
      // Same status before and after: this row records who handed the case to whom.
      await recordHistory(
        m,
        id,
        app.status,
        app.status,
        actor,
        `Reassigned from ${previous?.name ?? 'unassigned'} to ${target.name}`,
      );
    });
    return this.applications.get(id, actor);
  }

  /** Loan officers a case can be reassigned to. */
  async loanOfficers() {
    const rows = await this.ds.getRepository(Staff).find({ where: { role: Role.LOAN_OFFICER }, order: { name: 'ASC', id: 'ASC' } });
    return rows.map((s) => ({ id: s.id, name: s.name }));
  }

  private async lock(m: EntityManager, id: string): Promise<Application> {
    const app = await m.findOne(Application, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!app) throw new NotFoundException(`Application ${id} was not found.`);
    return app;
  }

  /** Closes the case's OPEN request, if it has one (a REFERRED case being withdrawn has none). */
  private async closeOpen(m: EntityManager, applicationId: string, status: 'COMPLIED' | 'WITHDRAWN', actor: AuthUser) {
    const open = await m.findOneBy(InformationRequest, { applicationId, status: 'OPEN' });
    if (!open) return;
    open.status = status;
    open.closedBy = actor.id;
    open.closedAt = new Date();
    await m.save(InformationRequest, open);
  }
}

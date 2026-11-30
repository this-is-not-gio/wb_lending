import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { AuthUser } from '@wb-lending/core';
import { Application, ApplicationStatus } from '../application/application.entity';
import { recordHistory } from '../application/transition';
import { ScreeningCheck } from './screening-check.entity';
import { insertCheck, latestCheck } from './screening-checks';
import { ScreeningService } from './screening.service';

/** Statuses on which a reviewer may act on a held case (design 10). */
export const SCREENABLE_STATUSES: readonly string[] = [
  ApplicationStatus.REFERRED,
  ApplicationStatus.PENDING_APPROVAL,
  ApplicationStatus.PENDING_COMMITTEE,
];

export interface ScreeningCheckView {
  id: number;
  stage: string;
  status: string;
  match: boolean | null;
  kind: string | null;
  note: string | null;
  actorId: string | null;
  actorName: string | null;
  at: Date;
}

export function toCheckView(c: ScreeningCheck): ScreeningCheckView {
  return {
    id: Number(c.id),
    stage: c.stage,
    status: c.status,
    match: c.match,
    kind: c.kind,
    note: c.note,
    actorId: c.actorId,
    actorName: c.actorName,
    at: c.createdAt,
  };
}

/** Hold state of a case derived from its newest check. */
export function holdOf(latest: ScreeningCheck | null): 'NONE' | 'AWAITING_SCREENING' | 'SANCTIONS_MATCH' {
  if (!latest) return 'NONE';
  if (latest.status === 'UNAVAILABLE') return 'AWAITING_SCREENING';
  return latest.match ? 'SANCTIONS_MATCH' : 'NONE';
}

function resultText(c: ScreeningCheck): string {
  if (c.status === 'UNAVAILABLE') return 'unavailable';
  return c.match ? 'match' : 'clear';
}

/**
 * Reviewer actions on a held case: re-run screening and manual clearance (design 10). Neither changes the case
 * status or the decision record; each stores an append-only check and an activity-history row.
 */
@Injectable()
export class ScreeningReviewService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly screening: ScreeningService,
  ) {}

  async checks(id: string) {
    const app = await this.ds.getRepository(Application).findOneBy({ id });
    if (!app) throw new NotFoundException(`Application ${id} was not found.`);
    const rows = await this.ds.getRepository(ScreeningCheck).find({ where: { applicationId: id }, order: { id: 'DESC' } });
    return { hold: holdOf(rows[0] ?? null), latest: rows[0] ? toCheckView(rows[0]) : null, checks: rows.map(toCheckView) };
  }

  async rescreen(id: string, actor: AuthUser): Promise<ScreeningCheckView> {
    const app = await this.ds.getRepository(Application).findOneBy({ id });
    if (!app) throw new NotFoundException(`Application ${id} was not found.`);
    this.assertScreenable(app);
    // The call runs outside any transaction, so a timeout never holds a lock.
    const result = await this.screening.screen(app.applicantId, app.id);
    return this.ds.transaction(async (m) => {
      const locked = await this.lock(m, id);
      this.assertScreenable(locked);
      const check = await insertCheck(m, id, 'RESCREEN', result, actor);
      await recordHistory(m, id, locked.status, locked.status, actor, `AML screening re-run: ${resultText(check)}`);
      return toCheckView(check);
    });
  }

  async manualClearance(id: string, note: string, actor: AuthUser): Promise<ScreeningCheckView> {
    return this.ds.transaction(async (m) => {
      const locked = await this.lock(m, id);
      this.assertScreenable(locked);
      const last = await latestCheck(m, id);
      if (!last || last.status !== 'UNAVAILABLE') {
        throw new ConflictException(
          last?.match
            ? 'A sanctions match cannot be cleared by hand.'
            : 'There is nothing to clear: the latest AML screening is not unavailable.',
        );
      }
      const check = await insertCheck(m, id, 'MANUAL_CLEARANCE', { status: 'OK', match: false }, actor, note);
      await recordHistory(m, id, locked.status, locked.status, actor, `AML manual clearance recorded: ${note}`);
      return toCheckView(check);
    });
  }

  private assertScreenable(app: Application): void {
    if (!SCREENABLE_STATUSES.includes(app.status)) {
      throw new ConflictException(`AML screening actions need a referred, pending-approval or committee case; this one is ${app.status}.`);
    }
  }

  private async lock(m: EntityManager, id: string): Promise<Application> {
    const app = await m.findOne(Application, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!app) throw new NotFoundException(`Application ${id} was not found.`);
    return app;
  }
}

import { ActivityHistory, Application, transition } from '@wb-lending/base';
import { Role } from '@wb-lending/core';
import { createApplicationWithDocs, createTestApp, resetCases, SEED, TestCtx, tokenFor } from './helpers';

describe('case-activity', () => {
  let ctx: TestCtx;
  let officer: string;
  const paolo = { id: SEED.staff.paolo, name: 'Paolo Tan', role: Role.LOAN_OFFICER };

  beforeAll(async () => {
    ctx = await createTestApp();
    officer = await tokenFor(ctx, SEED.staff.paolo);
  });
  beforeEach(() => resetCases(ctx.ds));
  afterAll(() => ctx.app.close());

  const create = async () =>
    (await createApplicationWithDocs(ctx, officer)).body;
  const view = async (id: string) =>
    (await ctx.http().get(`/applications/${id}`).set('Authorization', `Bearer ${officer}`).expect(200)).body;

  it('Creation is recorded', async () => {
    const app = await create();
    const { history } = await view(app.id);
    expect(history).toHaveLength(2); // submitted + automated decision
    expect(history[1]).toMatchObject({ actorName: 'Decision engine', action: 'Automated decision: APPROVE' });
    expect(history[0]).toMatchObject({
      actorName: 'Paolo Tan',
      actorRole: 'LOAN_OFFICER',
      action: 'Application submitted',
      fromStatus: null,
      toStatus: 'SUBMITTED',
    });
    expect(new Date(history[0].createdAt).getTime()).not.toBeNaN();
  });

  it('Ordered history', async () => {
    const app = await create();
    const entity = await ctx.ds.getRepository(Application).findOneByOrFail({ id: app.id });
    await ctx.ds.transaction((m) => transition(m, entity, 'REFERRED', paolo, 'Referred'));
    await ctx.ds.transaction((m) => transition(m, entity, 'DECLINED', paolo, 'Declined'));
    const { history, application } = await view(app.id);
    expect(application.status).toBe('DECLINED');
    expect(history.map((h: { action: string }) => h.action)).toEqual([
      'Application submitted', 'Automated decision: APPROVE', 'Referred', 'Declined',
    ]);
    expect(history.map((h: { fromStatus: string }) => h.fromStatus)).toEqual([null, 'SUBMITTED', 'APPROVED', 'REFERRED']);
  });

  it('status is unchanged when the history insert fails', async () => {
    const app = await create();
    const entity = await ctx.ds.getRepository(Application).findOneByOrFail({ id: app.id });
    // A null actor name violates NOT NULL on activity_history, so the history insert fails (the staff foreign key was dropped for borrowers).
    const ghost = { ...paolo, name: null as unknown as string };
    await expect(ctx.ds.transaction((m) => transition(m, entity, 'REFERRED', ghost, 'Referred'))).rejects.toThrow();
    const reloaded = await ctx.ds.getRepository(Application).findOneByOrFail({ id: app.id });
    expect(reloaded.status).toBe('APPROVED');
    expect(await ctx.ds.getRepository(ActivityHistory).countBy({ applicationId: app.id })).toBe(2);
  });

  it('transition() refuses to run outside a transaction', async () => {
    const app = await create();
    const entity = await ctx.ds.getRepository(Application).findOneByOrFail({ id: app.id });
    await expect(transition(ctx.ds.manager, entity, 'REFERRED', paolo, 'x')).rejects.toThrow(/inside a transaction/);
  });

  it('No mutation endpoints', async () => {
    const app = await create();
    for (const method of ['put', 'patch', 'delete'] as const) {
      const res = await (ctx.http() as any)[method](`/applications/${app.id}/history/1`).set('Authorization', `Bearer ${officer}`);
      expect([404, 405]).toContain(res.status);
      const res2 = await (ctx.http() as any)[method](`/applications/${app.id}`).set('Authorization', `Bearer ${officer}`);
      expect([404, 405]).toContain(res2.status);
    }
    expect((await view(app.id)).history).toHaveLength(2);
  });

  it('database rejects edits to history rows', async () => {
    const app = await create();
    await expect(ctx.ds.query(`UPDATE activity_history SET action = 'x' WHERE application_id = $1`, [app.id])).rejects.toThrow(
      /append-only/,
    );
    await expect(ctx.ds.query(`DELETE FROM activity_history WHERE application_id = $1`, [app.id])).rejects.toThrow(/append-only/);
  });

  it('seed is idempotent', async () => {
    const { seed } = await import('@wb-lending/base');
    const counts = async () =>
      ctx.ds.query(
        `SELECT (SELECT count(*) FROM staff)::int s, (SELECT count(*) FROM product)::int p, (SELECT count(*) FROM applicant)::int a`,
      );
    const before = await counts();
    await seed(ctx.ds);
    expect(await counts()).toEqual(before);
    expect(before[0]).toEqual({ s: 11, p: 2, a: 15 }); // ten people + the non-login Decision engine; PL + Home loan; 9 + 6 applicants
  });
});

import { ActivityHistory, Application, transition } from '@wb-lending/base';
import { Role } from '@wb-lending/core';
import { createTestApp, resetCases, SEED, TestCtx, tokenFor, validApplication } from './helpers';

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
    (await ctx.http().post('/applications').set('Authorization', `Bearer ${officer}`).send(validApplication()).expect(201))
      .body;
  const view = async (id: string) =>
    (await ctx.http().get(`/applications/${id}`).set('Authorization', `Bearer ${officer}`).expect(200)).body;

  it('Creation is recorded', async () => {
    const app = await create();
    const { history } = await view(app.id);
    expect(history).toHaveLength(1);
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
    await ctx.ds.transaction((m) => transition(m, entity, 'CHECKS', paolo, 'Checks started'));
    await ctx.ds.transaction((m) => transition(m, entity, 'REVIEW', paolo, 'Referred'));
    const { history, application } = await view(app.id);
    expect(application.status).toBe('REVIEW');
    expect(history.map((h: { action: string }) => h.action)).toEqual(['Application submitted', 'Checks started', 'Referred']);
    expect(history.map((h: { fromStatus: string }) => h.fromStatus)).toEqual([null, 'SUBMITTED', 'CHECKS']);
  });

  it('status is unchanged when the history insert fails', async () => {
    const app = await create();
    const entity = await ctx.ds.getRepository(Application).findOneByOrFail({ id: app.id });
    // Unknown actor id violates the staff foreign key, so the history insert fails.
    const ghost = { ...paolo, id: '99999999-0000-4000-8000-000000000000' };
    await expect(ctx.ds.transaction((m) => transition(m, entity, 'CHECKS', ghost, 'Checks started'))).rejects.toThrow();
    const reloaded = await ctx.ds.getRepository(Application).findOneByOrFail({ id: app.id });
    expect(reloaded.status).toBe('SUBMITTED');
    expect(await ctx.ds.getRepository(ActivityHistory).countBy({ applicationId: app.id })).toBe(1);
  });

  it('transition() refuses to run outside a transaction', async () => {
    const app = await create();
    const entity = await ctx.ds.getRepository(Application).findOneByOrFail({ id: app.id });
    await expect(transition(ctx.ds.manager, entity, 'CHECKS', paolo, 'x')).rejects.toThrow(/inside a transaction/);
  });

  it('No mutation endpoints', async () => {
    const app = await create();
    for (const method of ['put', 'patch', 'delete'] as const) {
      const res = await (ctx.http() as any)[method](`/applications/${app.id}/history/1`).set('Authorization', `Bearer ${officer}`);
      expect([404, 405]).toContain(res.status);
      const res2 = await (ctx.http() as any)[method](`/applications/${app.id}`).set('Authorization', `Bearer ${officer}`);
      expect([404, 405]).toContain(res2.status);
    }
    expect((await view(app.id)).history).toHaveLength(1);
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
    expect(before[0]).toEqual({ s: 4, p: 1, a: 6 });
  });
});

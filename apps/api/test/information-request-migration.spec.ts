import { createTestApp, TestCtx } from './helpers';

describe('information-request migration', () => {
  let ctx: TestCtx;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  const tableExists = async () =>
    (await ctx.ds.query(`SELECT to_regclass('public.information_request') AS t`))[0].t !== null;
  const columnExists = async () =>
    (await ctx.ds.query(`SELECT 1 FROM information_schema.columns WHERE table_name = 'application' AND column_name = 'assigned_officer_id'`)).length === 1;
  const statusCheck = async (): Promise<string> =>
    (await ctx.ds.query(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'application_status_check'`))[0].def;

  it('up: adds the statuses, the assignee column, the table and one-OPEN-per-application', async () => {
    expect(await tableExists()).toBe(true);
    expect(await columnExists()).toBe(true);
    const def = await statusCheck();
    expect(def).toContain('INFO_REQUESTED');
    expect(def).toContain('WITHDRAWN');
    const [index] = await ctx.ds.query(`SELECT indexdef FROM pg_indexes WHERE indexname = 'information_request_open_uq'`);
    expect(index.indexdef).toContain('UNIQUE');
    expect(index.indexdef).toContain(`'OPEN'`);
  });

  it('down then up again: reverses cleanly and re-applies', async () => {
    // Later migrations (e.g. CollectionsQueue) sit on top; undo down to and including InformationRequest.
    for (;;) {
      const [last] = await ctx.ds.query(`SELECT name FROM migrations ORDER BY id DESC LIMIT 1`);
      await ctx.ds.undoLastMigration();
      if (last.name === 'InformationRequest1765000000000') break;
    }
    expect(await tableExists()).toBe(false);
    expect(await columnExists()).toBe(false);
    expect(await statusCheck()).not.toContain('INFO_REQUESTED');

    await ctx.ds.runMigrations();
    expect(await tableExists()).toBe(true);
    expect(await columnExists()).toBe(true);
    expect(await statusCheck()).toContain('WITHDRAWN');
  });
});

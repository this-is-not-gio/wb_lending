import { COLLECTIONS_SEED, seedCollections, TenantModule } from '@wb-lending/base';
import { createTestApp, resetCases, SEED, TestCtx, tokenFor, validApplication } from './helpers';

/** tenant-settings (T2): tenant card, module flags and their backend enforcement, users list. */
describe('tenant-settings', () => {
  let ctx: TestCtx;
  let leo: string;
  let paolo: string;
  let rina: string;
  let marco: string;
  let jun: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const get = (path: string, t = leo) => ctx.http().get(path).set(auth(t));
  const setModule = (key: string, body: unknown, t = leo) => ctx.http().put(`/admin/tenant/modules/${key}`).set(auth(t)).send(body as object);
  const n = async (table: string) => (await ctx.ds.query(`SELECT count(*)::int AS n FROM ${table}`))[0].n as number;
  const flags = async () => (await get('/admin/tenant').expect(200)).body.modules as { key: string; enabled: boolean }[];
  const disabled = (res: { body: { type: string } }) => expect(res.body.type).toBe('/problems/module-disabled');

  beforeAll(async () => {
    ctx = await createTestApp();
    await seedCollections(ctx.ds, '2026-11-29', SEED.staff.marco);
    [leo, paolo, rina, marco, jun] = await Promise.all(
      [SEED.staff.leo, SEED.staff.paolo, SEED.staff.rina, SEED.staff.marco, SEED.staff.jun].map((id) => tokenFor(ctx, id)),
    );
  });
  afterAll(async () => {
    await resetCases(ctx.ds);
    await ctx.ds.query('DELETE FROM applicant WHERE id = ANY($1)', [Object.values(COLLECTIONS_SEED.applicant)]);
    await ctx.app.close();
  });
  beforeEach(async () => {
    await ctx.ds.query('TRUNCATE admin_audit RESTART IDENTITY');
    await ctx.ds.query('UPDATE tenant_module SET enabled = true');
  });

  describe('Tenant card', () => {
    it('Leo reads the tenant', async () => {
      const { body } = await get('/admin/tenant').expect(200);
      expect(body.tenant).toEqual({
        name: 'Kalinaw Bank',
        region: 'Manila (Asia/Manila)',
        currency: 'PHP',
        languages: ['en', 'fil'],
        holidayCalendar: 'PH 2026 BSP calendar',
      });
      expect(body.modules.map((m: { key: string; enabled: boolean }) => [m.key, m.enabled])).toEqual([
        ['COLLECTIONS', true],
        ['EMAIL_INTAKE', true],
      ]);
    });

    it('Both on by default (fresh migration seeds both enabled)', async () => {
      const rows = await ctx.ds.getRepository(TenantModule).find({ order: { key: 'ASC' } });
      expect(rows.map((r) => [r.key, r.enabled])).toEqual([['COLLECTIONS', true], ['EMAIL_INTAKE', true]]);
      expect((await flags()).every((m) => m.enabled)).toBe(true);
    });

    it('Other roles refused', async () => {
      const res = await get('/admin/tenant', rina).expect(403);
      expect(res.body.status).toBe(403);
      await setModule('COLLECTIONS', { enabled: false }, rina).expect(403);
    });
  });

  describe('Module flags', () => {
    it('Toggle is audited', async () => {
      await setModule('COLLECTIONS', { enabled: false }).expect(200);
      expect((await flags()).find((m) => m.key === 'COLLECTIONS')?.enabled).toBe(false);
      const rows = await ctx.ds.query('SELECT actor_id, actor_name, action, target, from_value, to_value FROM admin_audit');
      expect(rows).toEqual([
        { actor_id: SEED.staff.leo, actor_name: 'Leo Santiago', action: 'MODULE_SET', target: 'COLLECTIONS', from_value: 'ON', to_value: 'OFF' },
      ]);
      const audit = (await get('/admin/audit').expect(200)).body;
      expect(audit[0]).toMatchObject({ action: 'MODULE_SET', target: 'COLLECTIONS', from: 'ON', to: 'OFF' });
    });

    it('Turning back on is audited too', async () => {
      await setModule('COLLECTIONS', { enabled: false }).expect(200);
      await setModule('COLLECTIONS', { enabled: true }).expect(200);
      const rows = await ctx.ds.query('SELECT from_value, to_value FROM admin_audit ORDER BY id');
      expect(rows).toEqual([{ from_value: 'ON', to_value: 'OFF' }, { from_value: 'OFF', to_value: 'ON' }]);
    });

    it('Same state writes nothing', async () => {
      const before = await ctx.ds.query(`SELECT updated_at FROM tenant_module WHERE key = 'EMAIL_INTAKE'`);
      const res = await setModule('EMAIL_INTAKE', { enabled: true }).expect(200);
      expect(res.body).toMatchObject({ key: 'EMAIL_INTAKE', enabled: true });
      expect(await n('admin_audit')).toBe(0);
      expect(await ctx.ds.query(`SELECT updated_at FROM tenant_module WHERE key = 'EMAIL_INTAKE'`)).toEqual(before);
    });

    it('Non-admin refused', async () => {
      const res = await setModule('COLLECTIONS', { enabled: false }, paolo).expect(403);
      expect(res.body.status).toBe(403);
      expect((await flags()).every((m) => m.enabled)).toBe(true);
      expect(await n('admin_audit')).toBe(0);
    });

    it('Bad input', async () => {
      await setModule('NOPE', { enabled: false }).expect(404);
      await setModule('COLLECTIONS', { enabled: 'no' }).expect(400);
      await setModule('COLLECTIONS', {}).expect(400);
      expect(await n('admin_audit')).toBe(0);
      expect((await flags()).every((m) => m.enabled)).toBe(true);
    });

    it('A failing flag update rolls back its audit row', async () => {
      // Make the flag update fail after the audit insert, inside the same transaction.
      await ctx.ds.query(`
        CREATE FUNCTION tenant_module_fail() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'boom'; END; $$ LANGUAGE plpgsql`);
      await ctx.ds.query('CREATE TRIGGER tenant_module_fail BEFORE UPDATE ON tenant_module FOR EACH ROW EXECUTE FUNCTION tenant_module_fail()');
      try {
        await setModule('COLLECTIONS', { enabled: false }).expect(500);
      } finally {
        await ctx.ds.query('DROP TRIGGER tenant_module_fail ON tenant_module');
        await ctx.ds.query('DROP FUNCTION tenant_module_fail');
      }
      expect(await n('admin_audit')).toBe(0);
      expect((await flags()).every((m) => m.enabled)).toBe(true);
    });
  });

  describe('Enforcement', () => {
    it('Collections off', async () => {
      await setModule('COLLECTIONS', { enabled: false }).expect(200);
      const res = await get('/collections/queue', jun).expect(404);
      disabled(res);
    });

    it('Back on, records intact', async () => {
      const before = (await get('/collections/queue', jun).expect(200)).body;
      expect(JSON.stringify(before)).toContain('LN-90001');
      await setModule('COLLECTIONS', { enabled: false }).expect(200);
      await get('/collections/queue', jun).expect(404);
      await setModule('COLLECTIONS', { enabled: true }).expect(200);
      const after = (await get('/collections/queue', jun).expect(200)).body;
      expect(after).toEqual(before);
    });

    it('Restructuring and write-offs follow the Collections flag', async () => {
      const lists = ['/collections/restructures', '/collections/write-offs'];
      const before: unknown[] = [];
      for (const p of lists) before.push((await get(p, rina).expect(200)).body);
      await setModule('COLLECTIONS', { enabled: false }).expect(200);
      for (const p of lists) {
        disabled(await get(p, rina).expect(404));
        disabled(await get(p, jun).expect(404));
      }
      await setModule('COLLECTIONS', { enabled: true }).expect(200);
      for (const [i, p] of lists.entries()) expect((await get(p, rina).expect(200)).body).toEqual(before[i]);
    });

    it('Intake off', async () => {
      await ctx.http().post('/applications/drafts').set(auth(paolo)).send(validApplication()).expect(201);
      await get('/intake/batches', paolo).expect(200);
      await setModule('EMAIL_INTAKE', { enabled: false }).expect(200);
      disabled(await get('/intake/batches', paolo).expect(404));
      const drafts = await get('/applications/drafts', paolo).expect(200);
      expect(drafts.body.length).toBeGreaterThan(0);
    });

    it('Other routes unaffected', async () => {
      await setModule('COLLECTIONS', { enabled: false }).expect(200);
      await setModule('EMAIL_INTAKE', { enabled: false }).expect(200);
      await get('/applications', paolo).expect(200);
      await get('/admin/tenant').expect(200);
    });

    it('Role refusals do not leak a disabled module', async () => {
      await get('/collections/queue', rina).expect(403);
      await get('/collections/queue', leo).expect(403);
      await setModule('COLLECTIONS', { enabled: false }).expect(200);
      disabled(await get('/collections/queue', rina).expect(404));
      disabled(await get('/collections/queue', leo).expect(404));
      disabled(await get('/collections/queue', marco).expect(404));
      await setModule('COLLECTIONS', { enabled: true }).expect(200);
      await get('/collections/queue', rina).expect(403);
      await get('/collections/queue', leo).expect(403);
    });

    it('Letter case and slashes do not bypass', async () => {
      await setModule('EMAIL_INTAKE', { enabled: false }).expect(200);
      for (const path of ['/Intake/batches', '/INTAKE//batches/', '/intake/batches?x=1']) {
        disabled(await get(path, paolo).expect(404));
      }
    });

    it('A prefix lookalike is not swallowed by the guard', async () => {
      await setModule('COLLECTIONS', { enabled: false }).expect(200);
      const res = await get('/collections-x', jun).expect(404);
      expect(res.body.type).not.toBe('/problems/module-disabled');
    });

    it('A missing token is still 401', async () => {
      await setModule('COLLECTIONS', { enabled: false }).expect(200);
      await ctx.http().get('/collections/queue').expect(401);
    });
  });

  describe('Identity response', () => {
    it('Modules listed', async () => {
      await setModule('COLLECTIONS', { enabled: false }).expect(200);
      const me = await get('/auth/me', paolo).expect(200);
      expect(me.body).toMatchObject({ id: SEED.staff.paolo, name: 'Paolo Tan', role: 'LOAN_OFFICER', enabledModules: ['EMAIL_INTAKE'] });
    });

    it('is included for the tenant administrator too', async () => {
      const me = await get('/auth/me', leo).expect(200);
      expect(me.body.enabledModules).toEqual(['COLLECTIONS', 'EMAIL_INTAKE']);
    });
  });

  describe('Users list', () => {
    it('Staff listed with Rina\'s limit', async () => {
      const { body } = await get('/admin/users').expect(200);
      const humans = Object.values(SEED.staff);
      expect(body.map((u: { id: string }) => u.id).sort()).toEqual([...humans].sort());
      expect(body.map((u: { name: string }) => u.name)).toEqual([...body.map((u: { name: string }) => u.name)].sort());
      expect(body.find((u: { id: string }) => u.id === SEED.engine)).toBeUndefined();
      expect(body.find((u: { name: string }) => u.name === 'Decision engine')).toBeUndefined();
      expect(body.find((u: { id: string }) => u.id === SEED.staff.rina)).toEqual({
        id: SEED.staff.rina,
        name: 'Rina Aquino',
        role: 'APPROVER',
        approvalLimitCentavos: 100000000,
        allowedGrades: ['A', 'B', 'C'],
      });
      expect(body.find((u: { id: string }) => u.id === SEED.staff.paolo)).toMatchObject({ approvalLimitCentavos: null, allowedGrades: [] });
    });

    it('Other roles refused', async () => {
      const res = await get('/admin/users', marco).expect(403);
      expect(res.body.status).toBe(403);
    });
  });
});

import { randomUUID } from 'crypto';
import { AdminAudit, IntegrationCall } from '@wb-lending/base';
import { createApplicationWithDocs, createTestApp, SEED, signOffer, TestCtx, tokenFor } from './helpers';

describe('integrations-console', () => {
  let ctx: TestCtx;
  let leo: string;
  let paolo: string;
  let marco: string;
  let ella: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const put = (svc: string, mode: string, t = leo) => ctx.http().put(`/simulators/${svc}`).set(auth(t)).send({ mode });
  const integrations = async () => (await ctx.http().get('/admin/integrations').set(auth(leo)).expect(200)).body;
  const adapter = async (key: string) => (await integrations()).adapters.find((a: { key: string }) => a.key === key);
  const calls = async (qs = '') => (await ctx.http().get(`/admin/integration-calls${qs}`).set(auth(leo)).expect(200)).body;
  const n = async (table: string) => (await ctx.ds.query(`SELECT count(*)::int AS n FROM ${table}`))[0].n as number;

  beforeAll(async () => {
    process.env.CORE_TIMEOUT_MS = '300';
    ctx = await createTestApp();
    [leo, paolo, marco, ella] = await Promise.all(
      [SEED.staff.leo, SEED.staff.paolo, SEED.staff.marco, SEED.staff.ella].map((id) => tokenFor(ctx, id)),
    );
  });
  afterAll(async () => {
    delete process.env.CORE_TIMEOUT_MS;
    await ctx.app.close();
  });
  beforeEach(async () => {
    for (const svc of ['credit-bureau', 'core-banking', 'disbursement']) await put(svc, 'NORMAL').expect(200);
    await ctx.ds.query('TRUNCATE admin_audit, integration_call, activity_history, idempotency_record, document, application RESTART IDENTITY CASCADE');
  });

  describe('Integration registry', () => {
    it('Leo sees every adapter', async () => {
      const body = await integrations();
      expect(body.adapters.map((a: { key: string }) => a.key)).toEqual(['credit-bureau', 'aml-screening', 'core-banking', 'disbursement', 'e-sign', 'clock']);
      for (const a of body.adapters.filter((x: { key: string }) => x.key !== 'clock')) {
        expect(a).toMatchObject({ providerMode: 'SIMULATED', status: 'HEALTHY', mode: 'NORMAL', lastCall: null });
        expect(a.fallback).toBeTruthy();
      }
      expect(body.adapters[0].fallback).toBe('Route to manual review');
    });

    it('Status follows the switch', async () => {
      await put('credit-bureau', 'OUTAGE').expect(200);
      expect(await adapter('credit-bureau')).toMatchObject({ mode: 'OUTAGE', status: 'OUTAGE' });
      expect(await adapter('core-banking')).toMatchObject({ status: 'HEALTHY' });
      await put('disbursement', 'TIMEOUT').expect(200);
      expect(await adapter('disbursement')).toMatchObject({ mode: 'TIMEOUT', status: 'TIMEOUT' });
    });

    it('Sandbox and live unavailable', async () => {
      const { providerModes } = await integrations();
      expect(providerModes).toEqual([
        { mode: 'SIMULATED', available: true },
        { mode: 'SANDBOX', available: false },
        { mode: 'LIVE', available: false },
      ]);
    });
  });

  describe('Tenant administrator only', () => {
    it('Other roles refused', async () => {
      const rina = await tokenFor(ctx, SEED.staff.rina);
      for (const t of [paolo, rina, marco, ella]) {
        for (const path of ['/admin/integrations', '/admin/integration-calls', '/admin/audit']) {
          const res = await ctx.http().get(path).set(auth(t)).expect(403);
          expect(res.body).toMatchObject({ status: 403 });
        }
        await put('credit-bureau', 'OUTAGE', t).expect(403);
      }
      expect((await ctx.http().get('/simulators/credit-bureau').set(auth(leo))).body).toEqual({ mode: 'NORMAL' });
      expect(await n('admin_audit')).toBe(0);
    });

    it('Not signed in', async () => {
      await ctx.http().get('/admin/integrations').expect(401);
      await ctx.http().get('/admin/integration-calls').expect(401);
      await ctx.http().get('/admin/audit').expect(401);
    });
  });

  describe('Switch changes are audited', () => {
    it('Switch is recorded', async () => {
      await put('credit-bureau', 'OUTAGE').expect(200);
      const rows = await ctx.ds.query('SELECT * FROM admin_audit');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        actor_id: SEED.staff.leo, actor_name: 'Leo Santiago', actor_role: 'TENANT_ADMIN',
        action: 'SIMULATOR_MODE_SET', target: 'credit-bureau', from_value: 'NORMAL', to_value: 'OUTAGE',
      });
      expect((await ctx.http().get('/simulators/credit-bureau').set(auth(leo))).body).toEqual({ mode: 'OUTAGE' });
    });

    it('Same mode writes nothing', async () => {
      await put('core-banking', 'NORMAL').expect(200);
      expect(await n('admin_audit')).toBe(0);
    });

    it('Unknown mode', async () => {
      const res = await put('disbursement', 'BROKEN').expect(400);
      expect(res.body).toMatchObject({ status: 400 });
      expect((await ctx.http().get('/simulators/disbursement').set(auth(leo))).body).toEqual({ mode: 'NORMAL' });
      expect(await n('admin_audit')).toBe(0);
    });

    it('Audit failure blocks the change', async () => {
      const spy = jest.spyOn(ctx.ds.getRepository(AdminAudit), 'insert').mockRejectedValueOnce(new Error('audit down'));
      const res = await put('credit-bureau', 'OUTAGE');
      spy.mockRestore();
      expect(res.status).toBeGreaterThanOrEqual(500);
      expect((await ctx.http().get('/simulators/credit-bureau').set(auth(leo))).body).toEqual({ mode: 'NORMAL' });
    });
  });

  describe('Append-only tables', () => {
    it('Audit row cannot be changed', async () => {
      await put('credit-bureau', 'OUTAGE').expect(200);
      await expect(ctx.ds.query(`UPDATE admin_audit SET to_value = 'X'`)).rejects.toThrow(/append-only/);
      await expect(ctx.ds.query('DELETE FROM admin_audit')).rejects.toThrow(/append-only/);
      expect((await ctx.ds.query('SELECT to_value FROM admin_audit'))[0].to_value).toBe('OUTAGE');
    });

    it('Call row cannot be changed', async () => {
      await ctx.ds.query(`INSERT INTO integration_call (service, operation, outcome, latency_ms) VALUES ('credit-bureau', 'get-file', 'OK', 5)`);
      await expect(ctx.ds.query(`UPDATE integration_call SET outcome = 'ERROR'`)).rejects.toThrow(/append-only/);
      await expect(ctx.ds.query('DELETE FROM integration_call')).rejects.toThrow(/append-only/);
      expect((await ctx.ds.query('SELECT outcome FROM integration_call'))[0].outcome).toBe('OK');
    });
  });

  describe('Every external call is logged', () => {
    it('Successful bureau call logged', async () => {
      const id = (await createApplicationWithDocs(ctx, paolo)).body.id as string;
      // Screening runs alongside the bureau on every decision (screening-simulator), so filter to the bureau.
      const rows = await ctx.ds.query(`SELECT * FROM integration_call WHERE service = 'credit-bureau'`);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ service: 'credit-bureau', operation: 'get-file', application_id: id, outcome: 'OK' });
    });

    it('Bureau outage logged', async () => {
      await put('credit-bureau', 'OUTAGE').expect(200);
      const res = await createApplicationWithDocs(ctx, paolo);
      expect(res.body.status).toBe('REFERRED');
      expect(res.body.decision.reasons.map((r: { code: string }) => r.code)).toContain('BUREAU_UNAVAILABLE');
      const rows = await calls('?service=credit-bureau');
      expect(rows[0]).toMatchObject({ service: 'credit-bureau', outcome: 'OUTAGE', applicationId: res.body.id });
    });

    it('Calls carry no payload', async () => {
      await createApplicationWithDocs(ctx, paolo);
      const [row] = await calls();
      expect(Object.keys(row).sort()).toEqual(['applicationId', 'applicationRef', 'at', 'id', 'latencyMs', 'operation', 'outcome', 'service']);
    });

    it('Logging failure is harmless', async () => {
      const spy = jest.spyOn(ctx.ds.getRepository(IntegrationCall), 'insert').mockRejectedValue(new Error('log down'));
      const res = await createApplicationWithDocs(ctx, paolo);
      spy.mockRestore();
      expect(res.body.status).toBe('APPROVED');
      expect(await n('decision_record')).toBe(1);
    });

    it('Core banking timeout then retry', async () => {
      const id = (await createApplicationWithDocs(ctx, paolo)).body.id as string;
      await signOffer(ctx, id);
      await ctx.http().post(`/applications/${id}/booking`).set(auth(marco)).set('Idempotency-Key', randomUUID()).expect(200);
      const confirm = (k: string) =>
        ctx.http().post(`/applications/${id}/booking/check`).set(auth(ella)).set('Idempotency-Key', k).send({ action: 'CONFIRM' });

      await put('core-banking', 'TIMEOUT').expect(200);
      await confirm(randomUUID()).expect(503);
      expect((await ctx.http().get(`/applications/${id}`).set(auth(ella)).expect(200)).body.application.status).toBe('PENDING_CHECKER');
      expect(await adapter('core-banking')).toMatchObject({ lastCall: { outcome: 'TIMEOUT', operation: 'open-account' } });
      await put('core-banking', 'NORMAL').expect(200);
      // A fresh key: the same key would replay the stored 503 (booking's existing "Same key after a failure replays it").
      await confirm(randomUUID()).expect(200);

      expect(await n('loan_account')).toBe(1);
      const core = (await calls('?service=core-banking')).reverse();
      expect(core.map((c: { outcome: string }) => c.outcome)).toEqual(['TIMEOUT', 'OK']);
      expect(await adapter('core-banking')).toMatchObject({ lastCall: { outcome: 'OK' } });
    });
  });

  describe('Business clock (task 7.1)', () => {
    const putClock = (now: unknown, t = leo) => ctx.http().put('/simulators/clock').set(auth(t)).send({ now });
    afterEach(async () => { await putClock(null).expect(200); });

    it('Clock is the fifth descriptor', async () => {
      expect(await adapter('clock')).toMatchObject({
        category: 'Time', fallback: 'Use real time', mode: 'REAL', normalMode: 'REAL', status: 'HEALTHY', providerMode: 'SIMULATED',
      });
    });

    it('Clock change is audited and shown as overridden', async () => {
      const now = '2026-12-15T02:00:00.000Z';
      await putClock(now).expect(200);
      expect(await adapter('clock')).toMatchObject({ mode: now, status: 'OVERRIDDEN' });
      await putClock(now).expect(200); // same value writes nothing
      await putClock(null).expect(200);
      const rows = await ctx.ds.getRepository(AdminAudit).find({ order: { id: 'ASC' } });
      expect(rows.map((r) => [r.target, r.fromValue, r.toValue, r.actorId])).toEqual([
        ['clock', 'REAL', now, SEED.staff.leo],
        ['clock', now, 'REAL', SEED.staff.leo],
      ]);
    });

    it('Invalid clock value is 400 and writes nothing', async () => {
      const res = await putClock('not-a-date').expect(400);
      expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
      expect(await n('admin_audit')).toBe(0);
      expect(await adapter('clock')).toMatchObject({ mode: 'REAL' });
    });

    it('Other roles refused the clock', async () => {
      for (const id of [SEED.staff.paolo, SEED.staff.rina, SEED.staff.marco, SEED.staff.ella, SEED.staff.jun]) {
        const t = await tokenFor(ctx, id);
        await ctx.http().get('/simulators/clock').set(auth(t)).expect(403);
        await putClock(null, t).expect(403);
      }
    });
  });

  describe('Call log and audit read endpoints', () => {
    const insertCall = (service: string, outcome = 'OK') =>
      ctx.ds.query(`INSERT INTO integration_call (service, operation, outcome, latency_ms) VALUES ($1, 'op', $2, 5)`, [service, outcome]);

    it('Newest first and filtered', async () => {
      await insertCall('credit-bureau');
      await insertCall('core-banking');
      await insertCall('core-banking', 'TIMEOUT');
      const rows = await calls('?service=core-banking');
      expect(rows.map((r: { service: string }) => r.service)).toEqual(['core-banking', 'core-banking']);
      expect(rows[0].outcome).toBe('TIMEOUT');
    });

    it('Limit respected', async () => {
      for (let i = 0; i < 60; i++) await insertCall('credit-bureau');
      const rows = await calls();
      expect(rows).toHaveLength(50);
      expect(rows[0].id).toBeGreaterThan(rows[49].id);
      expect(await calls('?limit=5')).toHaveLength(5);
    });

    it('Bad filter', async () => {
      await ctx.http().get('/admin/integration-calls?service=foo').set(auth(leo)).expect(400);
      await ctx.http().get('/admin/integration-calls?limit=500').set(auth(leo)).expect(400);
      await ctx.http().get('/admin/integration-calls?limit=0').set(auth(leo)).expect(400);
      await ctx.http().get('/admin/audit?limit=abc').set(auth(leo)).expect(400);
    });

    it('Audit list', async () => {
      await put('credit-bureau', 'OUTAGE').expect(200);
      await put('core-banking', 'TIMEOUT').expect(200);
      const rows = (await ctx.http().get('/admin/audit').set(auth(leo)).expect(200)).body;
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({ actor: { name: 'Leo Santiago', role: 'TENANT_ADMIN' }, target: 'core-banking', from: 'NORMAL', to: 'TIMEOUT' });
      expect(rows[1]).toMatchObject({ target: 'credit-bureau', to: 'OUTAGE' });
    });
  });
});

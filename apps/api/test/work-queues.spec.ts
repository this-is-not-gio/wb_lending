import { ApplicationService, seedDemoCases } from '@wb-lending/base';
import { applicationBody, applicationCount, createTestApp, resetCases, SEED, TestCtx, tokenFor, validApplication } from './helpers';

interface Row {
  id: string;
  reference: string;
  status: string;
  applicant: { fullName: string };
  grade: string | null;
  reason: string | null;
  owner: string | null;
  officer: { name: string; role: string } | null;
  stageEnteredAt: string;
  slaDueAt: string | null;
  slaMinutesLeft: number | null;
  slaState: string | null;
}

describe('work-queues: queue fields in GET /applications', () => {
  let ctx: TestCtx;
  let paolo: string;
  let rina: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const pesos = (n: number) => n * 100;
  const list = async (): Promise<Row[]> => (await ctx.http().get('/applications').set(auth(paolo)).expect(200)).body;
  const create = async (applicantId: string, amountPesos: number, tenorMonths: number) =>
    (
      await ctx
        .http()
        .post('/applications')
        .set(auth(paolo))
        .send(await applicationBody(ctx, paolo, { applicantId, amount: pesos(amountPesos), tenorMonths }))
        .expect(201)
    ).body;

  beforeAll(async () => {
    ctx = await createTestApp();
    paolo = await tokenFor(ctx, SEED.staff.paolo);
    rina = await tokenFor(ctx, SEED.staff.rina);
  });
  beforeEach(() => resetCases(ctx.ds));
  afterAll(() => ctx.app.close());

  it('Referred case row: grade, reason, owner, stage entry and due time', async () => {
    const joel = await create(SEED.applicant.joel, 200_000, 36);
    expect(joel.status).toBe('REFERRED');
    const row = (await list()).find((r) => r.id === joel.id)!;
    expect(row.grade).toBe('C');
    expect(row.reason).toBeTruthy();
    expect(row.owner).toBe('Loan officers');
    expect(row.officer).toEqual({ name: 'Paolo Tan', role: 'LOAN_OFFICER' }); // the creating officer, shown in the Owner column
    expect(Date.parse(row.slaDueAt!) - Date.parse(row.stageEnteredAt)).toBe(8 * 3_600_000);
    expect(row.slaState).toBe('ON_TRACK');
    expect(row.slaMinutesLeft).toBeGreaterThan(7 * 60);
  });

  it('Closed case row: a reason but no owner, due time or SLA state', async () => {
    const carlos = await create(SEED.applicant.sanctions, 100_000, 12);
    expect(carlos.status).toBe('DECLINED');
    const row = (await list()).find((r) => r.id === carlos.id)!;
    expect(row.reason).toBeTruthy();
    expect(row.owner).toBeNull();
    expect(row.slaDueAt).toBeNull();
    expect(row.slaMinutesLeft).toBeNull();
    expect(row.slaState).toBeNull();
  });

  it('Stage entry uses activity history: it moves when the case moves to PENDING_APPROVAL', async () => {
    const joel = await create(SEED.applicant.joel, 200_000, 36);
    const before = (await list()).find((r) => r.id === joel.id)!;
    await ctx
      .http()
      .post(`/applications/${joel.id}/recommendation`)
      .set(auth(paolo))
      .send({ action: 'COUNTER_OFFER', amount: pesos(120_000), tenorMonths: 36, reasonCode: 'RR_REDUCED_EXPOSURE' })
      .expect(200);
    const row = (await list()).find((r) => r.id === joel.id)!;
    expect(row.status).toBe('PENDING_APPROVAL');
    expect(row.owner).toBe('Approvers');
    const [{ at }] = await ctx.ds.query(
      `SELECT max(created_at) AS at FROM activity_history WHERE application_id = $1 AND to_status = 'PENDING_APPROVAL'`,
      [joel.id],
    );
    expect(new Date(row.stageEnteredAt).getTime()).toBe(new Date(at).getTime());
    expect(new Date(row.stageEnteredAt).getTime()).toBeGreaterThan(new Date(before.stageEnteredAt).getTime());
    expect(Date.parse(row.slaDueAt!) - Date.parse(row.stageEnteredAt)).toBe(4 * 3_600_000);
    expect(rina).toBeTruthy();
  });

  it('Officer sees waiting cases: INFO_REQUESTED stays in the officer queue with no SLA clock', async () => {
    const joel = await create(SEED.applicant.joel, 200_000, 36);
    await ctx.http().post(`/applications/${joel.id}/information-requests`).set(auth(paolo)).send({ message: 'Please clarify' }).expect(201);
    const row = (await list()).find((r) => r.id === joel.id)!;
    expect(row.status).toBe('INFO_REQUESTED');
    expect(row.owner).toBe('Loan officers');
    expect(row.slaDueAt).toBeNull();
    expect(row.slaMinutesLeft).toBeNull();
    expect(row.slaState).toBeNull();
    const filtered: Row[] = (await ctx.http().get('/applications?status=INFO_REQUESTED').set(auth(paolo)).expect(200)).body;
    expect(filtered.map((r) => r.id)).toEqual([joel.id]);
  });

  it('Clock restarts when the borrower complies: stage entry moves to the return to REFERRED', async () => {
    const joel = await create(SEED.applicant.joel, 200_000, 36);
    await ctx.http().post(`/applications/${joel.id}/information-requests`).set(auth(paolo)).send({ message: 'Please clarify' }).expect(201);
    await ctx.http().post(`/applications/${joel.id}/information-requests/current/complete`).set(auth(paolo)).send({}).expect(200);
    const row = (await list()).find((r) => r.id === joel.id)!;
    expect(row.status).toBe('REFERRED');
    const [{ at }] = await ctx.ds.query(
      `SELECT max(created_at) AS at FROM activity_history WHERE application_id = $1 AND from_status = 'INFO_REQUESTED' AND to_status = 'REFERRED'`,
      [joel.id],
    );
    expect(new Date(row.stageEnteredAt).getTime()).toBe(new Date(at).getTime());
    expect(Date.parse(row.slaDueAt!) - Date.parse(row.stageEnteredAt)).toBe(8 * 3_600_000);
    expect(row.slaState).toBe('ON_TRACK');
  });

  it('Withdrawn is closed: no owner, due time or SLA state', async () => {
    const joel = await create(SEED.applicant.joel, 200_000, 36);
    await ctx.http().post(`/applications/${joel.id}/withdraw`).set(auth(paolo)).send({}).expect(200);
    const row = (await list()).find((r) => r.id === joel.id)!;
    expect(row.status).toBe('WITHDRAWN');
    expect(row.owner).toBeNull();
    expect(row.slaDueAt).toBeNull();
    expect(row.slaState).toBeNull();
  });

  it('Existing fields are still present on each row', async () => {
    await create(SEED.applicant.maria, 150_000, 24);
    const [row] = (await list()) as unknown as Record<string, unknown>[];
    for (const k of ['id', 'reference', 'status', 'amount', 'tenorMonths', 'createdAt', 'applicant', 'product']) {
      expect(row).toHaveProperty(k);
    }
  });
});

describe('work-queues: backdated demo seed', () => {
  let ctx: TestCtx;
  let paolo: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  beforeAll(async () => {
    ctx = await createTestApp();
    paolo = await tokenFor(ctx, SEED.staff.paolo);
  });
  afterAll(async () => {
    await resetCases(ctx.ds);
    await ctx.app.close();
  });

  it('shows every SLA state, with the history rows carrying the backdated time', async () => {
    await resetCases(ctx.ds);
    await seedDemoCases(ctx.ds, ctx.app.get(ApplicationService));
    const rows: Row[] = (await ctx.http().get('/applications').set(auth(paolo)).expect(200)).body;
    const state = Object.fromEntries(rows.map((r) => [r.applicant.fullName, r.slaState]));
    expect(state).toEqual({
      'Joel Reyes': 'ON_TRACK',
      'Ana Villanueva': 'BREACHED',
      'Ramon Cruz': 'WAY_PAST',
      'Liza Fernandez': 'DUE_SOON',
      // An open offer waits on the borrower: no staff owner and no SLA clock.
      'Maria Santos': 'ON_TRACK', // APPROVED has a 24h send-offer SLA
      'Carlos Mendoza': null,
      // Waiting on the borrower for over a day, and withdrawn: neither has an SLA clock.
      'Teresa Lim': null,
      'Noel Garcia': null,
    });
    // Both the SUBMITTED and the decision history rows are backdated; none was updated afterwards.
    const ana = rows.find((r) => r.applicant.fullName === 'Ana Villanueva')!;
    const hist: { created_at: Date }[] = await ctx.ds.query(
      'SELECT created_at FROM activity_history WHERE application_id = $1 ORDER BY id',
      [ana.id],
    );
    expect(hist).toHaveLength(2);
    for (const h of hist) expect(Date.now() - h.created_at.getTime()).toBeGreaterThan(8 * 3_600_000);

    // The info-requested demo case waits with its request open, in the officer queue and with no SLA; the withdrawn one is closed.
    const teresa = rows.find((r) => r.applicant.fullName === 'Teresa Lim')!;
    expect(teresa).toMatchObject({ status: 'INFO_REQUESTED', owner: 'Loan officers', slaDueAt: null, slaMinutesLeft: null });
    const [open] = await ctx.ds.query(`SELECT status, items, requested_by FROM information_request WHERE application_id = $1`, [teresa.id]);
    expect(open).toMatchObject({ status: 'OPEN', requested_by: SEED.staff.paolo });
    expect(open.items).toEqual([{ label: 'Payslip (latest month)' }, { label: 'Government ID' }]);
    const noel = rows.find((r) => r.applicant.fullName === 'Noel Garcia')!;
    expect(noel).toMatchObject({ status: 'WITHDRAWN', owner: null, slaDueAt: null });
    // Both moves are in the activity history, backdated like the case.
    const teresaHist: { to_status: string; created_at: Date }[] = await ctx.ds.query(
      'SELECT to_status, created_at FROM activity_history WHERE application_id = $1 ORDER BY id',
      [teresa.id],
    );
    expect(teresaHist.map((h) => h.to_status)).toEqual(['SUBMITTED', 'REFERRED', 'INFO_REQUESTED']);
    expect(Date.now() - teresaHist[2].created_at.getTime()).toBeGreaterThan(25 * 3_600_000);

    // Idempotent: a second run adds nothing.
    const count = await applicationCount(ctx.ds);
    await seedDemoCases(ctx.ds, ctx.app.get(ApplicationService));
    expect(await applicationCount(ctx.ds)).toBe(count);
  });

  it('POST /applications cannot set the history time', async () => {
    await resetCases(ctx.ds);
    const res = await ctx
      .http()
      .post('/applications')
      .set(auth(paolo))
      .send({ ...(await applicationBody(ctx, paolo)), at: '2020-01-01T00:00:00.000Z' });
    expect(res.status).toBe(400);
    expect(await applicationCount(ctx.ds)).toBe(0);

    const ok = (await ctx.http().post('/applications').set(auth(paolo)).send(await applicationBody(ctx, paolo)).expect(201)).body;
    const [{ created_at }] = await ctx.ds.query('SELECT created_at FROM activity_history WHERE application_id = $1 ORDER BY id LIMIT 1', [ok.id]);
    expect(Date.now() - created_at.getTime()).toBeLessThan(60_000);
  });
});

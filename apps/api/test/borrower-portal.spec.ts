import { RequestMethod } from '@nestjs/common';
import { ModulesContainer } from '@nestjs/core';
import { ANY_SIGNED_IN_KEY, IS_PUBLIC_KEY, Role, ROLES_KEY } from '@wb-lending/core';
import {
  borrowerToken, createApplicationWithDocs, createTestApp, resetCases, SAMPLE_PDF, SEED, TestCtx, tokenFor, uploadPortalDocument, uploadRequiredDocs,
} from './helpers';

const FORBIDDEN_KEYS = ['status', 'grade', 'score', 'reasonCodes', 'votes', 'voter', 'minutes', 'conditions', 'decision', 'committee'];

/** Every key (at any depth) of a JSON value. */
function allKeys(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => allKeys(x, out));
  else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      out.add(k);
      allKeys(x, out);
    }
  }
  return out;
}

describe('borrower-portal', () => {
  let ctx: TestCtx;
  let paolo: string;
  let rina: string;
  let jose: string;
  let mariaVillareal: string;
  let leo: string;
  let maria: string;
  let joel: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const pesos = (n: number) => n * 100;

  const consents = { creditCheck: true, dataProcessing: true, terms: true };
  const portalDocs = async (token: string) => [
    (await uploadPortalDocument(ctx, token, 'GOVERNMENT_ID')).id,
    (await uploadPortalDocument(ctx, token, 'PAYSLIP')).id,
  ];
  const apply = async (token: string, overrides: object = {}, expectStatus = 201) => {
    const res = await ctx
      .http()
      .post('/portal/applications')
      .set(auth(token))
      .send({
        productId: SEED.product.pl,
        amount: 15000000,
        tenorMonths: 24,
        purpose: 'Home renovation',
        documentIds: await portalDocs(token),
        consents,
        ...overrides,
      });
    if (res.status !== expectStatus) throw new Error(`expected ${expectStatus}, got ${res.status}: ${JSON.stringify(res.body)}`);
    return res;
  };
  const getPortal = (token: string, id: string) => ctx.http().get(`/portal/applications/${id}`).set(auth(token));
  const staffView = async (id: string) => (await ctx.http().get(`/applications/${id}`).set(auth(paolo)).expect(200)).body;
  const count = async (sql: string) => (await ctx.ds.query(sql))[0].n as number;

  /** Joel: referred on a thin file, created by Paolo for the staff-side steps. */
  const joelReferred = async () =>
    (await createApplicationWithDocs(ctx, paolo, { applicantId: SEED.applicant.joel, amount: pesos(200_000), tenorMonths: 36 })).body.id as string;

  beforeAll(async () => {
    ctx = await createTestApp();
    [paolo, rina, jose, mariaVillareal, leo] = await Promise.all(
      [SEED.staff.paolo, SEED.staff.rina, SEED.staff.jose, SEED.staff.maria, SEED.staff.leo].map((id) => tokenFor(ctx, id)),
    );
    maria = await borrowerToken(ctx, SEED.applicant.maria);
    joel = await borrowerToken(ctx, SEED.applicant.joel);
  });
  beforeEach(() => resetCases(ctx.ds));
  afterAll(async () => {
    await resetCases(ctx.ds);
    await ctx.app.close();
  });

  describe('Borrower demo sign-in', () => {
    it('Maria signs in', async () => {
      const res = await ctx.http().post('/portal/auth/demo-login').send({ applicantId: SEED.applicant.maria }).expect(200);
      expect(res.body.user).toEqual({ id: SEED.applicant.maria, name: 'Maria Santos', role: 'BORROWER' });
      expect(res.body.accessToken).toBeTruthy();
    });

    it('Unknown applicant', async () => {
      const res = await ctx.http().post('/portal/auth/demo-login').send({ applicantId: '20000000-0000-4000-8000-0000000000ff' }).expect(401);
      expect(res.type).toBe('application/problem+json');
    });

    it('The sign-in list is public and shows only id and full name', async () => {
      const res = await ctx.http().get('/portal/auth/applicants').expect(200);
      expect(res.body.length).toBeGreaterThan(2);
      for (const a of res.body) expect(Object.keys(a).sort()).toEqual(['fullName', 'id']);
      expect(res.body).toContainEqual({ id: SEED.applicant.maria, fullName: 'Maria Santos' });
    });

    it('GET /auth/me with a borrower token returns only identity', async () => {
      const res = await ctx.http().get('/auth/me').set(auth(maria)).expect(200);
      expect(res.body).toEqual({ id: SEED.applicant.maria, name: 'Maria Santos', role: 'BORROWER' });
    });
  });

  describe('Borrowers reach only portal routes', () => {
    it('Borrower on the application list and detail: 403 and no data', async () => {
      const id = await joelReferred();
      const list = await ctx.http().get('/applications').set(auth(maria)).expect(403);
      expect(list.type).toBe('application/problem+json');
      expect(JSON.stringify(list.body)).not.toContain('APP-');
      const one = await ctx.http().get(`/applications/${id}`).set(auth(maria)).expect(403);
      expect(JSON.stringify(one.body)).not.toContain('Joel');
    });

    it('Borrower on a portal route: 200', async () => {
      await ctx.http().get('/portal/applications').set(auth(maria)).expect(200);
    });

    it('Staff on a portal route: 403; no token: 401', async () => {
      const res = await ctx.http().get('/portal/applications').set(auth(paolo)).expect(403);
      expect(res.type).toBe('application/problem+json');
      await ctx.http().get('/portal/applications').expect(401);
      await ctx.http().post('/portal/applications/x/offer/accept').set(auth(paolo)).expect(403);
    });

    it('Every non-public, non-portal route refuses a borrower with 403', async () => {
      const controllers = [...ctx.app.get(ModulesContainer).values()].flatMap((m) => [...m.controllers.values()]);
      const methods: Record<number, 'get' | 'post' | 'put' | 'delete' | 'patch'> = {
        [RequestMethod.GET]: 'get', [RequestMethod.POST]: 'post', [RequestMethod.PUT]: 'put', [RequestMethod.DELETE]: 'delete', [RequestMethod.PATCH]: 'patch',
      };
      const joinPath = (...p: string[]) => '/' + p.map((x) => x.replace(/^\/|\/$/g, '')).filter(Boolean).join('/');
      const checked: string[] = [];
      for (const w of controllers) {
        const cls = w.metatype as (new () => unknown) | null;
        if (!cls) continue;
        const base: string = Reflect.getMetadata('path', cls) ?? '';
        for (const name of Object.getOwnPropertyNames(cls.prototype)) {
          if (name === 'constructor') continue;
          const fn = (cls.prototype as Record<string, unknown>)[name] as object;
          const method = Reflect.getMetadata('method', fn);
          if (method === undefined) continue;
          const roles: Role[] | undefined = Reflect.getMetadata(ROLES_KEY, fn) ?? Reflect.getMetadata(ROLES_KEY, cls);
          const isPublic = Reflect.getMetadata(IS_PUBLIC_KEY, fn) ?? Reflect.getMetadata(IS_PUBLIC_KEY, cls);
          const anySigned = Reflect.getMetadata(ANY_SIGNED_IN_KEY, fn) ?? Reflect.getMetadata(ANY_SIGNED_IN_KEY, cls);
          if (isPublic || anySigned || roles?.includes(Role.BORROWER)) continue;
          const url = joinPath(base, Reflect.getMetadata('path', fn) ?? '').replace(/:\w+/g, '00000000-0000-4000-8000-000000000000');
          const res = await ctx.http()[methods[method]](url).set(auth(maria)).send({});
          checked.push(`${methods[method].toUpperCase()} ${url} -> ${res.status}`);
          expect({ route: `${methods[method].toUpperCase()} ${url}`, status: res.status }).toEqual({ route: `${methods[method].toUpperCase()} ${url}`, status: 403 });
        }
      }
      expect(checked.length).toBeGreaterThan(40);
    });
  });

  describe('Borrower creates an application', () => {
    it('Maria applies: approved, preparing the offer, first history row by Maria as BORROWER', async () => {
      const res = await apply(maria);
      expect(res.body.borrowerStatus.label).toBe('Approved, preparing your offer');
      const sv = await staffView(res.body.id);
      expect(sv.application.status).toBe('APPROVED');
      expect(sv.application.createdById).toBe(SEED.applicant.maria);
      expect(sv.history[0]).toMatchObject({ actorName: 'Maria Santos', actorRole: 'BORROWER', fromStatus: null, toStatus: 'SUBMITTED' });
      expect(sv.documents).toHaveLength(2);
    });

    it('Consents are stored with time, terms version and channel PORTAL', async () => {
      const res = await apply(maria);
      const [row] = await ctx.ds.query('SELECT * FROM application_consent WHERE application_id = $1', [res.body.id]);
      expect(row).toMatchObject({ credit_check: true, data_processing: true, terms: true, channel: 'PORTAL', terms_version: '2026-11' });
      expect(row.consented_at).toBeTruthy();
    });

    it('Consent missing: 422 naming it, nothing created', async () => {
      const res = await apply(maria, { consents: { creditCheck: false, dataProcessing: true, terms: true } }, 422);
      expect(JSON.stringify(res.body)).toContain('creditCheck');
      const none = await apply(maria, { consents: undefined }, 422);
      expect(JSON.stringify(none.body)).toContain('terms');
      expect(await count('SELECT count(*)::int AS n FROM application')).toBe(0);
    });

    it('Outside product limits: 422, nothing created', async () => {
      const res = await apply(maria, { amount: pesos(5_000_000) }, 422);
      expect(JSON.stringify(res.body)).toContain('amount must be between');
      expect(await count('SELECT count(*)::int AS n FROM application')).toBe(0);
    });

    it('The applicant cannot be chosen', async () => {
      const res = await apply(maria, { applicantId: SEED.applicant.joel });
      const sv = await staffView(res.body.id);
      expect(sv.application.applicant.id).toBe(SEED.applicant.maria);
    });

    it('Upload a payslip: 201 with id, type and size', async () => {
      const res = await ctx.http().post('/portal/documents').set(auth(maria)).field('type', 'PAYSLIP').attach('file', SAMPLE_PDF, 'payslip.pdf').expect(201);
      expect(res.body).toMatchObject({ type: 'PAYSLIP', sizeBytes: SAMPLE_PDF.length });
      expect(res.body.id).toBeTruthy();
      await ctx.http().post('/portal/documents').set(auth(maria)).field('type', 'PAYSLIP').attach('file', Buffer.from('not a pdf'), 'x.txt').expect(422);
    });

    it("Attach another person's document: 422, nothing created", async () => {
      const joelDoc = await uploadPortalDocument(ctx, joel, 'PAYSLIP');
      await apply(maria, { documentIds: [joelDoc.id] }, 422);
      expect(await count('SELECT count(*)::int AS n FROM application')).toBe(0);
      // A staff-uploaded document is not the borrower's either.
      const [staffDoc] = await uploadRequiredDocs(ctx, paolo);
      await apply(maria, { documentIds: [staffDoc] }, 422);
    });
  });

  describe('Borrowers see only their own applications', () => {
    it('Own applications listed, newest first, with only the whitelisted fields', async () => {
      const a = (await apply(maria)).body;
      const b = (await apply(maria, { amount: pesos(100_000) })).body;
      await apply(joel, { amount: pesos(200_000), tenorMonths: 36 });
      const list = (await ctx.http().get('/portal/applications').set(auth(maria)).expect(200)).body;
      expect(list.map((x: { id: string }) => x.id)).toEqual([b.id, a.id]);
      expect(Object.keys(list[0]).sort()).toEqual(['amount', 'borrowerStatus', 'id', 'product', 'reference', 'submittedAt', 'tenorMonths']);
      expect(list[1]).toMatchObject({ amount: 15000000, tenorMonths: 24, borrowerStatus: { label: 'Approved, preparing your offer' } });
    });

    it("Someone else's application: 404", async () => {
      const j = (await apply(joel, { amount: pesos(200_000), tenorMonths: 36 })).body;
      const res = await getPortal(maria, j.id).expect(404);
      expect(res.type).toBe('application/problem+json');
      await ctx.http().post(`/portal/applications/${j.id}/offer/accept`).set(auth(maria)).send({}).expect(404);
      await ctx.http().post(`/portal/applications/${j.id}/info-response`).set(auth(maria)).send({ note: 'x' }).expect(404);
    });
  });

  describe('Borrower-visible status', () => {
    it('Status mapping covers every internal status', async () => {
      const { toBorrowerStatus } = await import('@wb-lending/base');
      const expected: Record<string, string> = {
        SUBMITTED: 'Submitted', REFERRED: 'In review', PENDING_APPROVAL: 'In review', PENDING_COMMITTEE: 'In review', INFO_REQUESTED: 'Action needed',
        APPROVED: 'Approved, preparing your offer', OFFER_SENT: 'Offer ready', OFFER_ACCEPTED: 'Sign your agreement', SIGNED: 'Signed, preparing your loan', PENDING_CHECKER: 'Signed, preparing your loan',
        DISBURSED: 'Disbursed', DECLINED: 'Not approved', OFFER_DECLINED: 'Offer declined', WITHDRAWN: 'Withdrawn',
      };
      for (const [status, label] of Object.entries(expected)) expect(toBorrowerStatus(status).label).toBe(label);
      expect(toBorrowerStatus('SOMETHING_NEW')).toMatchObject({ label: 'In progress' });
    });

    it('Case at committee: In review with the fixed next action', async () => {
      await ctx.http().put('/simulators/credit-bureau').set(auth(leo)).send({ mode: 'OUTAGE' }).expect(200);
      const j = (await apply(joel, { amount: pesos(150_000) })).body;
      await ctx.http().put('/simulators/credit-bureau').set(auth(leo)).send({ mode: 'NORMAL' }).expect(200);
      await ctx.http().post(`/applications/${j.id}/recommendation`).set(auth(paolo)).send({ action: 'APPROVE', reasonCode: 'RR_INCOME_VERIFIED' }).expect(200);
      await ctx.http().post(`/applications/${j.id}/committee`).set(auth(rina)).send({ note: 'No bureau score; needs committee' }).expect(200);
      const res = (await getPortal(joel, j.id).expect(200)).body;
      expect(res.borrowerStatus).toEqual({ label: 'In review', nextAction: 'We are reviewing your application. No action is needed from you.' });

      // Committee approves with one condition: Joel sees only "Approved, preparing your offer"; no vote, voter, condition or minutes.
      await ctx.http().post(`/applications/${j.id}/committee/votes`).set(auth(jose)).send({ vote: 'APPROVE_WITH_CONDITIONS', conditions: 'Re-pull bureau report before release' }).expect(200);
      await ctx.http().post(`/applications/${j.id}/committee/votes`).set(auth(mariaVillareal)).send({ vote: 'APPROVE' }).expect(200);
      const approved = (await getPortal(joel, j.id).expect(200)).body;
      expect(approved.borrowerStatus.label).toBe('Approved, preparing your offer');
      const text = JSON.stringify(approved);
      expect(text).not.toContain('Re-pull bureau');
      expect(text).not.toContain('Jose Santos');
      const keys = allKeys(approved);
      for (const k of FORBIDDEN_KEYS) expect(keys.has(k)).toBe(false);
    });

    it('Declined: fixed message and no reason code', async () => {
      const s = (await apply(await borrowerToken(ctx, SEED.applicant.sanctions), { amount: pesos(50_000), tenorMonths: 12 })).body;
      expect(s.borrowerStatus).toEqual({ label: 'Not approved', nextAction: 'We are unable to approve this application at this time.' });
      const text = JSON.stringify(s);
      expect(text).not.toMatch(/SANCTION|RR_|reasonCode/i);
      const keys = allKeys(s);
      for (const k of FORBIDDEN_KEYS) expect(keys.has(k)).toBe(false);
    });

    it('The detail response has none of the forbidden keys for an auto-approved case', async () => {
      const applied = (await apply(maria)).body;
      // send-offer: the offer is visible once an approver sends it.
      await ctx.http().post(`/applications/${applied.id}/offer/send`).set(auth(rina)).send({}).expect(200);
      const m = (await ctx.http().get(`/portal/applications/${applied.id}`).set(auth(maria)).expect(200)).body;
      const keys = allKeys(m);
      for (const k of FORBIDDEN_KEYS) expect(keys.has(k)).toBe(false);
      expect(m.offer).toMatchObject({ principalCentavos: 15000000, tenorMonths: 24, monthlyRateBps: 120 });
    });
  });

  describe('Borrower answers an information request', () => {
    const infoRequested = async () => {
      const j = (await apply(joel, { amount: pesos(200_000), tenorMonths: 36 })).body;
      await ctx
        .http()
        .post(`/applications/${j.id}/information-requests`)
        .set(auth(paolo))
        .send({ items: [{ label: '3 months bank statements' }], message: 'Please send your statements' })
        .expect(201);
      return j.id as string;
    };

    it('Open request shows its items to the borrower', async () => {
      const id = await infoRequested();
      const res = (await getPortal(joel, id).expect(200)).body;
      expect(res.borrowerStatus.label).toBe('Action needed');
      expect(res.openRequest.items).toEqual([{ label: '3 months bank statements' }]);
      expect(res.openRequest.respondedAt).toBeNull();
    });

    it('Joel sends bank statements: 200, attached, still INFO_REQUESTED, officer sees the response time', async () => {
      const id = await infoRequested();
      const doc = await uploadPortalDocument(ctx, joel, 'PAYSLIP');
      const res = await ctx.http().post(`/portal/applications/${id}/info-response`).set(auth(joel)).send({ documentIds: [doc.id], note: 'Attached' }).expect(200);
      expect(res.body.openRequest.respondedAt).toBeTruthy();
      expect(res.body.documents.map((d: { id: string }) => d.id)).toContain(doc.id);
      const sv = await staffView(id);
      expect(sv.application.status).toBe('INFO_REQUESTED');
      expect(sv.history.at(-1)).toMatchObject({ action: 'Borrower responded', fromStatus: 'INFO_REQUESTED', toStatus: 'INFO_REQUESTED', actorRole: 'BORROWER' });
      expect(sv.openInformationRequest).toMatchObject({ borrowerNote: 'Attached' });
      expect(sv.openInformationRequest.borrowerRespondedAt).toBeTruthy();
    });

    it('A second response overwrites note and time and adds documents (latest wins)', async () => {
      const id = await infoRequested();
      await ctx.http().post(`/portal/applications/${id}/info-response`).set(auth(joel)).send({ note: 'first' }).expect(200);
      const doc = await uploadPortalDocument(ctx, joel, 'PAYSLIP');
      await ctx.http().post(`/portal/applications/${id}/info-response`).set(auth(joel)).send({ documentIds: [doc.id], note: 'second' }).expect(200);
      expect((await staffView(id)).openInformationRequest.borrowerNote).toBe('second');
    });

    it('Empty response: 422 and nothing changes', async () => {
      const id = await infoRequested();
      await ctx.http().post(`/portal/applications/${id}/info-response`).set(auth(joel)).send({}).expect(422);
      await ctx.http().post(`/portal/applications/${id}/info-response`).set(auth(joel)).send({ note: '   ' }).expect(422);
      expect((await staffView(id)).history.at(-1).action).not.toBe('Borrower responded');
    });

    it("A document that is not the borrower's cannot be sent: 422", async () => {
      const id = await infoRequested();
      const mariaDoc = await uploadPortalDocument(ctx, maria, 'PAYSLIP');
      await ctx.http().post(`/portal/applications/${id}/info-response`).set(auth(joel)).send({ documentIds: [mariaDoc.id] }).expect(422);
    });

    it('Nothing open: 409', async () => {
      const m = (await apply(maria)).body;
      const res = await ctx.http().post(`/portal/applications/${m.id}/info-response`).set(auth(maria)).send({ note: 'hello' }).expect(409);
      expect(res.type).toBe('application/problem+json');
      expect(JSON.stringify(res.body)).not.toContain('APPROVED');
    });
  });
});

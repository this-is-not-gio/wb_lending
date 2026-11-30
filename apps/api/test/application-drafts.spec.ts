import { DocumentType } from '@wb-lending/base';
import { applicationCount, createTestApp, resetCases, SEED, TestCtx, tokenFor, uploadDocument, uploadRequiredDocs, validApplication } from './helpers';

describe('application-drafts', () => {
  let ctx: TestCtx;
  let officer: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const save = (body: unknown, token = officer) => ctx.http().post('/applications/drafts').set(auth(token)).send(body as object);
  const replace = (id: string, body: unknown, token = officer) => ctx.http().put(`/applications/drafts/${id}`).set(auth(token)).send(body as object);
  const read = (id: string, token = officer) => ctx.http().get(`/applications/drafts/${id}`).set(auth(token));
  const decisionCount = async () => (await ctx.ds.query('SELECT count(*)::int AS n FROM decision_record'))[0].n as number;
  const draftCount = async () => (await ctx.ds.query('SELECT count(*)::int AS n FROM application_draft'))[0].n as number;
  const { applicantId, productId, amount, tenorMonths, purpose } = validApplication();

  const withOtherOfficer = async (run: (token: string) => Promise<void>) => {
    const otherId = '00000000-0000-4000-8000-0000000000a2';
    await ctx.ds.query(`INSERT INTO staff (id, name, role, allowed_grades) VALUES ($1, 'Test Officer Three', 'LOAN_OFFICER', '{}')`, [otherId]);
    try {
      await run(await tokenFor(ctx, otherId));
    } finally {
      await ctx.ds.query('DELETE FROM document WHERE uploaded_by_id = $1', [otherId]);
      await ctx.ds.query('DELETE FROM application_draft WHERE created_by_id = $1', [otherId]);
      await ctx.ds.query('DELETE FROM staff WHERE id = $1', [otherId]);
    }
  };

  beforeAll(async () => {
    ctx = await createTestApp();
    officer = await tokenFor(ctx, SEED.staff.paolo);
  });
  beforeEach(() => resetCases(ctx.ds));
  afterAll(() => ctx.app.close());

  describe('Save a draft', () => {
    it('Save with only a customer', async () => {
      const res = await save({ applicantId }).expect(201);
      expect(res.body.id).toBeTruthy();
      expect(res.body.applicant.id).toBe(applicantId);
      expect(res.body.product).toBeNull();
      expect(res.body.amount).toBeNull();
      expect(await applicationCount(ctx.ds)).toBe(0);
      expect(await decisionCount()).toBe(0);
    });

    it('Save with everything filled in', async () => {
      const documentIds = await uploadRequiredDocs(ctx, officer);
      const res = await save({ applicantId, productId, amount, tenorMonths, purpose, documentIds }).expect(201);
      expect(res.body).toMatchObject({ amount, tenorMonths, purpose, product: { id: productId, code: 'PL' } });
      expect(res.body.documents.map((d: { id: string }) => d.id).sort()).toEqual([...documentIds].sort());
      const [row] = await ctx.ds.query('SELECT count(*)::int AS n FROM document WHERE draft_id = $1', [res.body.id]);
      expect(row.n).toBe(2);
    });

    it('Unknown customer or product', async () => {
      const unknown = '00000000-0000-4000-8000-00000000ffff';
      const a = await save({ applicantId: unknown }).expect(422);
      expect(a.body.errors.join(' ')).toContain('applicantId');
      const p = await save({ applicantId, productId: unknown }).expect(422);
      expect(p.body.errors.join(' ')).toContain('productId');
      expect(await draftCount()).toBe(0);
    });

    it('Amount outside product limits', async () => {
      const res = await save({ applicantId, productId, amount: 100, tenorMonths }).expect(422);
      expect(res.body.errors.length).toBeGreaterThan(0);
      expect(await draftCount()).toBe(0);
    });

    it('Not a loan officer', async () => {
      const rina = await tokenFor(ctx, SEED.staff.rina);
      await save({ applicantId }, rina).expect(403);
      await ctx.http().get('/applications/drafts').set(auth(rina)).expect(403);
    });
  });

  describe('Draft documents', () => {
    it('Saving again releases a left-out document', async () => {
      const [id1, id2] = await uploadRequiredDocs(ctx, officer);
      const first = await save({ applicantId, documentIds: [id1, id2] }).expect(201);
      const second = await replace(first.body.id, { applicantId, documentIds: [id1] }).expect(200);
      expect(second.body.documents.map((d: { id: string }) => d.id)).toEqual([id1]);
      const [row] = await ctx.ds.query('SELECT draft_id FROM document WHERE id = $1', [id2]);
      expect(row.draft_id).toBeNull();
      // and it is free to use again
      await save({ applicantId, documentIds: [id2] }).expect(201);
    });

    it("Another officer's document", async () => {
      await withOtherOfficer(async (other) => {
        const theirs = await uploadDocument(ctx, other, DocumentType.PAYSLIP);
        const res = await save({ applicantId, documentIds: [theirs.id] }).expect(422);
        expect(res.body.errors.join(' ')).toContain('another user');
        expect(await draftCount()).toBe(0);
      });
    });

    it('Document already on an application', async () => {
      const documentIds = await uploadRequiredDocs(ctx, officer);
      await ctx.http().post('/applications').set(auth(officer)).send({ ...validApplication(), documentIds }).expect(201);
      const res = await save({ applicantId, documentIds: [documentIds[0]] }).expect(422);
      expect(res.body.errors.join(' ')).toContain('already attached');
      expect(await draftCount()).toBe(0);
    });
  });

  describe('Drafts are private to their officer', () => {
    it('List own drafts', async () => {
      const a = await save({ applicantId }).expect(201);
      const b = await save({ applicantId, productId, amount, tenorMonths }).expect(201);
      await withOtherOfficer(async (other) => {
        await save({ applicantId }, other).expect(201);
        const res = await ctx.http().get('/applications/drafts').set(auth(officer)).expect(200);
        expect(res.body.map((d: { id: string }) => d.id)).toEqual([b.body.id, a.body.id]);
        expect(res.body[0]).toMatchObject({ applicant: { fullName: expect.any(String) }, amount, product: { code: 'PL' } });
        expect(res.body[0].updatedAt).toBeTruthy();
      });
    });

    it("Another officer's draft", async () => {
      const mine = await save({ applicantId }).expect(201);
      await withOtherOfficer(async (other) => {
        await read(mine.body.id, other).expect(404);
        await replace(mine.body.id, { applicantId }, other).expect(404);
        await ctx.http().post(`/applications/drafts/${mine.body.id}/submit`).set(auth(other)).send({ ...validApplication(), documentIds: ['00000000-0000-4000-8000-000000000099'] }).expect(404);
      });
      await read(mine.body.id).expect(200);
    });

    it('Not in application lists', async () => {
      const draft = await save({ applicantId, productId, amount, tenorMonths, purpose }).expect(201);
      const list = await ctx.http().get('/applications').set(auth(officer)).expect(200);
      expect(list.body).toEqual([]);
      const search = await ctx.http().get('/applications').query({ q: 'Maria' }).set(auth(officer)).expect(200);
      expect(search.body).toEqual([]);
      await ctx.http().get(`/applications/${draft.body.id}`).set(auth(officer)).expect(404);
    });
  });

  describe('Resume a draft', () => {
    it('Resume', async () => {
      const documentIds = await uploadRequiredDocs(ctx, officer);
      const saved = await save({ applicantId, productId, amount, tenorMonths, purpose, documentIds }).expect(201);
      const res = await read(saved.body.id).expect(200);
      expect(res.body).toMatchObject({ id: saved.body.id, amount, tenorMonths, purpose, applicant: { id: applicantId }, product: { id: productId } });
      expect(res.body.documents).toHaveLength(2);
      expect(res.body.documents[0]).toEqual(
        expect.objectContaining({ id: expect.any(String), type: expect.any(String), label: expect.any(String), fileName: expect.any(String), sizeBytes: expect.any(Number), contentType: 'application/pdf' }),
      );
    });
  });

  describe('Submit a draft', () => {
    it('Submit a complete draft', async () => {
      const documentIds = await uploadRequiredDocs(ctx, officer);
      const saved = await save({ applicantId, productId, amount, tenorMonths, purpose, documentIds }).expect(201);
      const res = await ctx
        .http()
        .post(`/applications/drafts/${saved.body.id}/submit`)
        .set(auth(officer))
        .send({ ...validApplication(), documentIds })
        .expect(201);
      expect(res.body.reference).toMatch(/^APP-/);
      expect(await draftCount()).toBe(0);
      const docs = await ctx.ds.query('SELECT application_id, draft_id FROM document');
      expect(docs).toHaveLength(2);
      for (const d of docs) {
        expect(d.application_id).toBe(res.body.id);
        expect(d.draft_id).toBeNull();
      }
      await ctx.http().get(`/applications/${res.body.id}`).set(auth(officer)).expect(200);
    });

    it('Submit without documents', async () => {
      const saved = await save({ applicantId, productId, amount, tenorMonths, purpose }).expect(201);
      const res = await ctx
        .http()
        .post(`/applications/drafts/${saved.body.id}/submit`)
        .set(auth(officer))
        .send(validApplication())
        .expect(201);
      expect(res.body.reference).toMatch(/^APP-/);
      expect(await draftCount()).toBe(0);
      expect(await applicationCount(ctx.ds)).toBe(1);
      const view = (await ctx.http().get(`/applications/${res.body.id}`).set(auth(officer)).expect(200)).body;
      expect(view.documents).toEqual([]);
    });

    it('Missing a required document', async () => {
      // Documents are optional: submitting only one of the two listed documents (or none) succeeds.
      const documentIds = await uploadRequiredDocs(ctx, officer);
      const saved = await save({ applicantId, productId, documentIds }).expect(201);
      const res = await ctx
        .http()
        .post(`/applications/drafts/${saved.body.id}/submit`)
        .set(auth(officer))
        .send({ ...validApplication(), documentIds: [documentIds[0]] })
        .expect(201);
      expect(await draftCount()).toBe(0);
      expect(await applicationCount(ctx.ds)).toBe(1);
      const view = (await ctx.http().get(`/applications/${res.body.id}`).set(auth(officer)).expect(200)).body;
      expect(view.documents).toHaveLength(1);
    });

    it('Submitted twice', async () => {
      const documentIds = await uploadRequiredDocs(ctx, officer);
      const saved = await save({ applicantId, documentIds }).expect(201);
      const body = { ...validApplication(), documentIds };
      await ctx.http().post(`/applications/drafts/${saved.body.id}/submit`).set(auth(officer)).send(body).expect(201);
      await ctx.http().post(`/applications/drafts/${saved.body.id}/submit`).set(auth(officer)).send(body).expect(404);
      expect(await applicationCount(ctx.ds)).toBe(1);
    });
  });
  describe('Draft source and extraction flags', () => {
    const history = (id: string) => ctx.ds.query('SELECT action, from_status, to_status, actor_name FROM draft_history WHERE draft_id = $1 ORDER BY id', [id]);

    it('Form draft source', async () => {
      const res = await save({ applicantId }).expect(201);
      expect(res.body.source).toBe('Form');
      expect(res.body.flags).toEqual(['Product missing', 'Amount missing', 'Tenor missing', 'Missing document: Government ID', 'Missing document: payslip']);
      const list = await ctx.http().get('/applications/drafts').set(auth(officer)).expect(200);
      expect(list.body[0]).toMatchObject({ id: res.body.id, source: 'Form', flags: res.body.flags });
    });

    it('Draft history', async () => {
      const first = await save({ applicantId }).expect(201);
      await replace(first.body.id, { applicantId, productId }).expect(200);
      expect(await history(first.body.id)).toEqual([
        { action: 'Draft saved', from_status: null, to_status: 'DRAFT', actor_name: 'Paolo Tan' },
        { action: 'Draft updated', from_status: 'DRAFT', to_status: 'DRAFT', actor_name: 'Paolo Tan' },
      ]);
      await expect(ctx.ds.query(`UPDATE draft_history SET action = 'x' WHERE draft_id = $1`, [first.body.id])).rejects.toThrow('append-only');
      await expect(ctx.ds.query('DELETE FROM draft_history WHERE draft_id = $1', [first.body.id])).rejects.toThrow('append-only');
    });

    it('Flags clear when fixed', async () => {
      const csv = Buffer.from(
        'full_name,date_of_birth,employer,monthly_income,monthly_obligations,product,amount,tenor_months,purpose\n' +
          'Maria Santos,1992-03-10,Lumen Health Systems,90000,0,PL,750000,24,Car repair\n',
      );
      const imported = await ctx.http().post('/intake/spreadsheets').set(auth(officer)).attach('file', csv, 'partner.csv').expect(201);
      const draft = imported.body.drafts[0];
      expect(draft.flags[0]).toContain('Amount outside product limits');
      const documentIds = await uploadRequiredDocs(ctx, officer);
      const fixed = await replace(draft.id, { applicantId, productId, amount, tenorMonths, purpose, documentIds }).expect(200);
      expect(fixed.body.flags).toEqual([]);
      expect(fixed.body.source).toBe('Partner spreadsheet, row 2');
    });

    it('Source in the application history', async () => {
      const saved = await save({ applicantId }).expect(201);
      const res = await ctx.http().post(`/applications/drafts/${saved.body.id}/submit`).set(auth(officer)).send(validApplication()).expect(201);
      const view = (await ctx.http().get(`/applications/${res.body.id}`).set(auth(officer)).expect(200)).body;
      expect(view.history.map((h: { action: string }) => h.action)).toContain('Created from Form');
      const rows = await history(saved.body.id);
      expect(rows[rows.length - 1]).toMatchObject({ action: 'Submitted', from_status: 'DRAFT', to_status: 'SUBMITTED' });
    });
  });
});

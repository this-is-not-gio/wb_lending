import { DocumentType } from '@wb-lending/base';
import {
  applicationBody, applicationCount, createTestApp, resetCases, SAMPLE_PDF, SAMPLE_PNG, SEED, TestCtx, tokenFor, uploadDocument,
  uploadRequiredDocs, validApplication,
} from './helpers';

describe('application-documents', () => {
  let ctx: TestCtx;
  let officer: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const docCount = async () => (await ctx.ds.query('SELECT count(*)::int AS n FROM document'))[0].n as number;
  const post = (body: unknown, token = officer) => ctx.http().post('/applications').set(auth(token)).send(body as object);
  const rawUpload = (token: string, type: string | undefined, file?: { buffer: Buffer; name: string }) => {
    let r = ctx.http().post('/documents').set(auth(token));
    if (type !== undefined) r = r.field('type', type);
    if (file) r = r.attach('file', file.buffer, file.name);
    return r;
  };

  beforeAll(async () => {
    ctx = await createTestApp();
    officer = await tokenFor(ctx, SEED.staff.paolo);
  });
  beforeEach(() => resetCases(ctx.ds));
  afterAll(() => ctx.app.close());

  describe('Required documents per product', () => {
    it('PL requires an ID and a payslip', async () => {
      const res = await ctx.http().get('/products').set(auth(officer)).expect(200);
      const pl = res.body.find((p: { code: string }) => p.code === 'PL');
      expect(pl.requiredDocuments).toEqual([
        { type: 'GOVERNMENT_ID', label: 'Government ID' },
        { type: 'PAYSLIP', label: 'Payslip (latest month)' },
      ]);
    });
  });

  describe('Upload a document', () => {
    it('Valid upload', async () => {
      const big = Buffer.concat([SAMPLE_PDF, Buffer.alloc(200 * 1024)]);
      const res = await rawUpload(officer, 'PAYSLIP', { buffer: big, name: 'payslip.pdf' }).expect(201);
      expect(res.body).toMatchObject({ type: 'PAYSLIP', fileName: 'payslip.pdf', sizeBytes: big.length, contentType: 'application/pdf' });
      expect(res.body.id).toBeTruthy();
      expect(await docCount()).toBe(1);
    });

    it('Content type comes from the bytes, not the declared type (PNG named .pdf)', async () => {
      const res = await rawUpload(officer, 'GOVERNMENT_ID', { buffer: SAMPLE_PNG, name: 'id.pdf' }).expect(201);
      expect(res.body.contentType).toBe('image/png');
    });

    it('Wrong file type', async () => {
      const res = await rawUpload(officer, 'PAYSLIP', { buffer: Buffer.from('just some text'), name: 'payslip.pdf' }).expect(422);
      expect(res.body.detail).toContain('Only PDF, JPG or PNG');
      expect(await docCount()).toBe(0);
    });

    it('File too large', async () => {
      const huge = Buffer.concat([SAMPLE_PDF, Buffer.alloc(11 * 1024 * 1024)]);
      const res = await rawUpload(officer, 'PAYSLIP', { buffer: huge, name: 'big.pdf' }).expect(413);
      expect(res.body.detail).toContain('10 MB');
      expect(await docCount()).toBe(0);
    });

    it('No file', async () => {
      await rawUpload(officer, 'PAYSLIP').expect(400);
      expect(await docCount()).toBe(0);
    });

    it.each([[undefined], ['SELFIE']])('Unknown document type (%p)', async (type) => {
      await rawUpload(officer, type, { buffer: SAMPLE_PDF, name: 'a.pdf' }).expect(400);
      expect(await docCount()).toBe(0);
    });

    it('Not a loan officer', async () => {
      const approver = await tokenFor(ctx, SEED.staff.rina);
      await rawUpload(approver, 'PAYSLIP', { buffer: SAMPLE_PDF, name: 'a.pdf' }).expect(403);
      expect(await docCount()).toBe(0);
    });
  });

  describe('Attach required documents on submission', () => {
    it('Only some documents', async () => {
      const id = (await uploadDocument(ctx, officer, DocumentType.GOVERNMENT_ID)).id;
      const res = await post({ ...validApplication(), documentIds: [id] }).expect(201);
      const view = (await ctx.http().get(`/applications/${res.body.id}`).set(auth(officer)).expect(200)).body;
      expect(view.documents.map((d: { type: string }) => d.type)).toEqual(['GOVERNMENT_ID']);
    });

    it.each([['omitted', undefined], ['empty', []]])('No documents (%s)', async (_label, documentIds) => {
      const res = await post(documentIds === undefined ? validApplication() : { ...validApplication(), documentIds }).expect(201);
      const view = (await ctx.http().get(`/applications/${res.body.id}`).set(auth(officer)).expect(200)).body;
      expect(view.documents).toEqual([]);
      expect(await applicationCount(ctx.ds)).toBe(1);
    });

    it('Unknown document', async () => {
      const ids = await uploadRequiredDocs(ctx, officer);
      await post({ ...validApplication(), documentIds: [...ids, '99999999-0000-4000-8000-000000000000'] }).expect(422);
      expect(await applicationCount(ctx.ds)).toBe(0);
    });

    it('Document already used', async () => {
      const ids = await uploadRequiredDocs(ctx, officer);
      await post({ ...validApplication(), documentIds: ids }).expect(201);
      const res = await post({ ...validApplication(), documentIds: ids }).expect(422);
      expect(res.body.errors.join(' ')).toContain('already attached');
      expect(await applicationCount(ctx.ds)).toBe(1);
    });

    it("Another officer's document", async () => {
      const otherId = '00000000-0000-4000-8000-0000000000a1';
      await ctx.ds.query(
        `INSERT INTO staff (id, name, role, allowed_grades) VALUES ($1, 'Test Officer Two', 'LOAN_OFFICER', '{}')`,
        [otherId],
      );
      try {
        const other = await tokenFor(ctx, otherId);
        const theirs = await uploadRequiredDocs(ctx, other);
        const res = await post({ ...validApplication(), documentIds: theirs }).expect(422);
        expect(res.body.errors.join(' ')).toContain('another user');
        expect(await applicationCount(ctx.ds)).toBe(0);
      } finally {
        await ctx.ds.query('DELETE FROM document WHERE uploaded_by_id = $1', [otherId]);
        await ctx.ds.query('DELETE FROM staff WHERE id = $1', [otherId]);
      }
    });

    it('Documents attached', async () => {
      const res = await post(await applicationBody(ctx, officer)).expect(201);
      const view = (await ctx.http().get(`/applications/${res.body.id}`).set(auth(officer)).expect(200)).body;
      expect(view.documents).toHaveLength(2);
      expect(view.documents.map((d: { type: string }) => d.type).sort()).toEqual(['GOVERNMENT_ID', 'PAYSLIP']);
      expect(view.documents.find((d: { type: string }) => d.type === 'PAYSLIP')).toMatchObject({
        label: 'Payslip (latest month)',
        fileName: 'payslip.pdf',
        contentType: 'application/pdf',
        sizeBytes: SAMPLE_PDF.length,
        uploadedBy: { id: SEED.staff.paolo, name: 'Paolo Tan' },
      });
      expect(view.documents[0].uploadedAt).toBeTruthy();
      expect(view.documents[0].content).toBeUndefined();
    });
  });

  describe('View and download documents', () => {
    it('Approver downloads a payslip', async () => {
      const ids = await uploadRequiredDocs(ctx, officer);
      const app = (await post({ ...validApplication(), documentIds: ids }).expect(201)).body;
      const view = (await ctx.http().get(`/applications/${app.id}`).set(auth(officer)).expect(200)).body;
      const payslip = view.documents.find((d: { type: string }) => d.type === 'PAYSLIP');
      const approver = await tokenFor(ctx, SEED.staff.rina);
      const res = await ctx
        .http()
        .get(`/documents/${payslip.id}/content`)
        .set(auth(approver))
        .buffer(true)
        .parse((r, cb) => {
          const chunks: Buffer[] = [];
          r.on('data', (c: Buffer) => chunks.push(c));
          r.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.headers['content-disposition']).toContain('payslip.pdf');
      expect((res.body as Buffer).equals(SAMPLE_PDF)).toBe(true);
    });

    it('All four roles can download', async () => {
      const doc = await uploadDocument(ctx, officer, DocumentType.PAYSLIP);
      for (const id of Object.values(SEED.staff).filter((s) => s !== SEED.staff.leo && s !== SEED.staff.celia)) {
        await ctx.http().get(`/documents/${doc.id}/content`).set(auth(await tokenFor(ctx, id))).expect(200);
      }
    });

    it.each(['99999999-0000-4000-8000-000000000000', 'not-a-uuid'])('Unknown or malformed document id (%s)', async (id) => {
      await ctx.http().get(`/documents/${id}/content`).set(auth(officer)).expect(404);
    });
  });
});

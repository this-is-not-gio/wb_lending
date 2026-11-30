import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DocumentType } from '@wb-lending/base';
import { applicationCount, createTestApp, resetCases, SEED, TestCtx, tokenFor, uploadDocument, uploadRequiredDocs } from './helpers';

const HEADER = 'full_name,date_of_birth,employer,monthly_income,monthly_obligations,product,amount,tenor_months,purpose';
/** Synthetic people. Row numbers count the header as row 1. */
const ROW_A = 'Lorenzo Dizon,1991-02-11,Cordillera Foods,38000,4000,PL,120000.50,24,Home repair';
const ROW_B = 'Celia Bautista,1988-08-23,Cordillera Foods,52000,6000,PL,200000,36,Tuition';
const ROW_C = 'Ramil Ocampo,1995-12-01,Cordillera Foods,30000,0,PL,80000,12,Appliance';
const NO_DOB = 'Joy Salonga,,Cordillera Foods,29000,0,PL,60000,12,Medical';
const csv = (...rows: string[]) => Buffer.from([HEADER, ...rows].join('\r\n') + '\r\n');

describe('email-file-intake', () => {
  let ctx: TestCtx;
  let paolo: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const upload = (buf: Buffer, token = paolo, filename = 'cordillera-foods.csv') =>
    ctx.http().post('/intake/spreadsheets').set(auth(token)).attach('file', buf, { filename, contentType: filename.endsWith('.csv') ? 'text/csv' : 'application/pdf' });
  const bundle = (body: object, token = paolo) => ctx.http().post('/intake/email-bundles').set(auth(token)).send(body);
  const count = async (table: string) => (await ctx.ds.query(`SELECT count(*)::int AS n FROM ${table}`))[0].n as number;
  const applicantsNamed = async (name: string) =>
    (await ctx.ds.query('SELECT count(*)::int AS n FROM applicant WHERE lower(full_name) = lower($1)', [name]))[0].n as number;
  const draftHistory = (draftId: string) =>
    ctx.ds.query('SELECT action, from_status, to_status, actor_name, intake_batch_id FROM draft_history WHERE draft_id = $1 ORDER BY id', [draftId]);
  const grace = { fullName: 'Grace Villamor', dateOfBirth: '1993-07-14', employer: 'Cordillera Foods', declaredMonthlyIncome: 4_500_000, monthlyObligations: 500_000 };

  const otherOfficerId = '00000000-0000-4000-8000-0000000003a1';

  beforeAll(async () => {
    ctx = await createTestApp();
    paolo = await tokenFor(ctx, SEED.staff.paolo);
    await ctx.ds.query(`INSERT INTO staff (id, name, role, allowed_grades) VALUES ($1, 'Test Officer Intake', 'LOAN_OFFICER', '{}') ON CONFLICT (id) DO NOTHING`, [otherOfficerId]);
  });
  // Customers registered here would be matched by later tests and counted by other suites' applicant lists.
  const removeRegistered = () =>
    ctx.ds.query(`DELETE FROM applicant WHERE full_name IN ('Lorenzo Dizon', 'Celia Bautista', 'Ramil Ocampo', 'Joy Salonga', 'Grace Villamor')`);
  beforeEach(async () => {
    await resetCases(ctx.ds);
    await removeRegistered();
  });
  afterAll(async () => {
    await resetCases(ctx.ds);
    await removeRegistered();
    await ctx.ds.query('DELETE FROM staff WHERE id = $1', [otherOfficerId]);
    await ctx.app.close();
  });

  describe('Import a partner spreadsheet', () => {
    it('Three rows imported', async () => {
      const res = await upload(csv(ROW_A, ROW_B, ROW_C)).expect(201);
      expect(res.body).toMatchObject({ kind: 'SPREADSHEET', fileName: 'cordillera-foods.csv', imported: 3, notImported: 0, rejected: [] });
      expect(res.body.drafts.map((d: { source: string }) => d.source)).toEqual([
        'Partner spreadsheet, row 2', 'Partner spreadsheet, row 3', 'Partner spreadsheet, row 4',
      ]);
      const [owners] = await ctx.ds.query('SELECT count(DISTINCT created_by_id)::int AS n, min(created_by_id::text) AS id FROM application_draft');
      expect(owners).toEqual({ n: 1, id: SEED.staff.paolo });
      expect(await applicationCount(ctx.ds)).toBe(0);
    });

    it('Wrong header', async () => {
      const bad = Buffer.from('full_name,date_of_birth,employer,monthly_income,monthly_obligations,product,tenor_months,purpose\nA,1990-01-01,X,1,0,PL,12,x\n');
      const res = await upload(bad).expect(422);
      expect(res.body.detail).toContain('amount');
      expect(await count('application_draft')).toBe(0);
      expect(await count('intake_batch')).toBe(0);
    });

    it('File too large: over 1 MB, over 200 rows, not CSV', async () => {
      const big = Buffer.concat([csv(ROW_A), Buffer.alloc(1024 * 1024, 'x')]);
      await upload(big).expect(422);
      await upload(csv(...Array.from({ length: 201 }, () => ROW_A))).expect(422);
      await upload(Buffer.from('%PDF-1.4\n%%EOF\n'), paolo, 'payslip.pdf').expect(422);
      expect(await count('application_draft')).toBe(0);
      expect(await count('intake_batch')).toBe(0);
    });

    it('The demo sample file: 4 imported, 1 needs attention, 1 not imported', async () => {
      const sample = readFileSync(join(__dirname, '../../../docs/samples/partner-salary-loans.csv'));
      const res = await upload(sample, paolo, 'partner-salary-loans.csv').expect(201);
      expect(res.body).toMatchObject({ imported: 4, needsAttention: 1, notImported: 1, rejected: [{ row: 3, reason: 'date of birth missing' }] });
      expect(res.body.drafts.find((d: { applicant: { id: string } }) => d.applicant.id === SEED.applicant.maria)).toBeTruthy();
    });

    it('Not a loan officer', async () => {
      for (const id of [SEED.staff.rina, SEED.staff.marco]) {
        await upload(csv(ROW_A), await tokenFor(ctx, id)).expect(403);
      }
      expect(await count('intake_batch')).toBe(0);
    });
  });

  describe('Customers matched or registered', () => {
    it('Existing customer reused', async () => {
      const before = await count('applicant');
      const res = await upload(csv('MARIA SANTOS,1992-03-10,Lumen Health Systems,90000,0,PL,100000,24,Car repair')).expect(201);
      expect(res.body.drafts[0].applicant.id).toBe(SEED.applicant.maria);
      expect(await count('applicant')).toBe(before);
    });

    it('Row without a customer', async () => {
      const res = await upload(csv(ROW_A, NO_DOB, ROW_B)).expect(201);
      expect(res.body.imported).toBe(2);
      expect(res.body.rejected).toEqual([{ row: 3, reason: 'date of birth missing' }]);
      expect(await applicantsNamed('Joy Salonga')).toBe(0);
      expect(res.body.drafts.map((d: { source: string }) => d.source)).toEqual(['Partner spreadsheet, row 2', 'Partner spreadsheet, row 4']);
    });

    it('A new customer is registered like POST /applicants', async () => {
      await upload(csv(ROW_A)).expect(201);
      const [a] = await ctx.ds.query(`SELECT *, date_of_birth::text AS date_of_birth FROM applicant WHERE full_name = 'Lorenzo Dizon'`);
      expect(a).toMatchObject({
        date_of_birth: '1991-02-11', employer: 'Cordillera Foods', declared_monthly_income_centavos: '3800000',
        verified_monthly_income_centavos: '3800000', monthly_obligations_centavos: '400000', years_as_customer: 0, bureau_file: 'NONE',
      });
    });
  });

  describe('Loan fields checked and flagged', () => {
    it('Amount above product limit', async () => {
      const res = await upload(csv('Celia Bautista,1988-08-23,Cordillera Foods,52000,6000,PL,750000,24,Tuition')).expect(201);
      const d = res.body.drafts[0];
      expect(d.amount).toBeNull();
      expect(d.flags).toContain('Amount outside product limits (₱20,000–₱500,000)');
      expect(res.body.needsAttention).toBe(1);
    });

    it('Peso amount converted exactly', async () => {
      const res = await upload(csv(ROW_A)).expect(201);
      expect(res.body.drafts[0].amount).toBe(12_000_050);
      expect(res.body.drafts[0].flags).toEqual(['Missing document: Government ID', 'Missing document: payslip']);
      expect(res.body.needsAttention).toBe(0);
    });

    it('Unknown product code is dropped and flagged', async () => {
      const res = await upload(csv('Ramil Ocampo,1995-12-01,Cordillera Foods,30000,0,XYZ,80000,12,Appliance')).expect(201);
      expect(res.body.drafts[0].product).toBeNull();
      expect(res.body.drafts[0].flags).toContain('Product missing');
    });
  });

  describe('Email bundle intake', () => {
    it('Bundle with documents', async () => {
      const documentIds = await uploadRequiredDocs(ctx, paolo);
      const res = await bundle({
        newApplicant: grace, sender: 'grace.villamor@example.com', subject: 'Salary loan documents',
        productId: SEED.product.pl, amount: 15_000_000, tenorMonths: 24, purpose: 'Tuition', documentIds,
      }).expect(201);
      expect(res.body.source).toBe('Email from grace.villamor@example.com');
      expect(res.body.flags).toEqual([]);
      expect(res.body.documents).toHaveLength(2);
      expect(await applicantsNamed('Grace Villamor')).toBe(1);
      const [batch] = await ctx.ds.query('SELECT kind, subject, sender, imported FROM intake_batch');
      expect(batch).toEqual({ kind: 'EMAIL', subject: 'Salary loan documents', sender: 'grace.villamor@example.com', imported: 1 });
    });

    it('Bundle missing a document', async () => {
      const id = (await uploadDocument(ctx, paolo, DocumentType.GOVERNMENT_ID)).id;
      const res = await bundle({ applicantId: SEED.applicant.maria, sender: 'maria@example.com', subject: 'Docs', productId: SEED.product.pl, documentIds: [id] }).expect(201);
      expect(res.body.flags).toContain('Missing document: payslip');
      expect(res.body.flags).not.toContain('Missing document: Government ID');
    });

    it("Another officer's document is refused", async () => {
      const other = await tokenFor(ctx, otherOfficerId);
      const id = (await uploadDocument(ctx, other, DocumentType.PAYSLIP)).id;
      const res = await bundle({ applicantId: SEED.applicant.maria, sender: 'maria@example.com', subject: 'Docs', documentIds: [id] }).expect(422);
      expect(res.body.errors.join(' ')).toContain('another user');
      expect(await count('intake_batch')).toBe(0);
      expect(await count('application_draft')).toBe(0);
    });

    it('Invalid sender', async () => {
      await bundle({ newApplicant: grace, sender: 'not-an-email', subject: 'Docs', documentIds: [] }).expect(400);
      expect(await applicantsNamed('Grace Villamor')).toBe(0);
      expect(await count('intake_batch')).toBe(0);
    });

    it('Customer given twice or not at all', async () => {
      await bundle({ sender: 'a@example.com', subject: 'Docs', documentIds: [] }).expect(400);
      await bundle({ applicantId: SEED.applicant.maria, newApplicant: grace, sender: 'a@example.com', subject: 'Docs', documentIds: [] }).expect(400);
    });

    it('Only loan officers use intake', async () => {
      const rina = await tokenFor(ctx, SEED.staff.rina);
      await bundle({ applicantId: SEED.applicant.maria, sender: 'a@example.com', subject: 'Docs', documentIds: [] }, rina).expect(403);
      await ctx.http().get('/intake/batches').set(auth(rina)).expect(403);
    });
  });

  describe('Intake batches are recorded', () => {
    it('Batch result', async () => {
      const res = await upload(csv(ROW_A, NO_DOB, ROW_B, ROW_C)).expect(201);
      expect(res.body).toMatchObject({ imported: 3, notImported: 1, rejected: [{ row: 3, reason: 'date of birth missing' }] });
      for (const d of res.body.drafts) {
        expect(d.intakeBatchId).toBe(res.body.id);
        const history = await draftHistory(d.id);
        expect(history).toEqual([
          { action: `Imported from ${d.source}`, from_status: null, to_status: 'DRAFT', actor_name: 'Paolo Tan', intake_batch_id: res.body.id },
        ]);
      }
      const list = await ctx.http().get('/intake/batches').set(auth(paolo)).expect(200);
      expect(list.body[0]).toMatchObject({ id: res.body.id, imported: 3, notImported: 1 });
    });

    it('Batches are private', async () => {
      await upload(csv(ROW_A)).expect(201);
      const other = await tokenFor(ctx, otherOfficerId);
      const list = await ctx.http().get('/intake/batches').set(auth(other)).expect(200);
      expect(list.body).toEqual([]);
    });

    it('List is capped at 20, newest first', async () => {
      for (let i = 0; i < 21; i++) {
        await bundle({ applicantId: SEED.applicant.maria, sender: `s${i}@example.com`, subject: `Bundle ${i}`, documentIds: [] }).expect(201);
      }
      const list = await ctx.http().get('/intake/batches').set(auth(paolo)).expect(200);
      expect(list.body).toHaveLength(20);
      expect(list.body[0].subject).toBe('Bundle 20');
    });
  });

  describe('Imported drafts enter the standard pipeline', () => {
    it('Submit an imported draft', async () => {
      const imported = await upload(csv(ROW_B)).expect(201);
      const d = imported.body.drafts[0];
      const documentIds = await uploadRequiredDocs(ctx, paolo);
      const res = await ctx.http().post(`/applications/drafts/${d.id}/submit`).set(auth(paolo))
        .send({ applicantId: d.applicant.id, productId: d.product.id, amount: d.amount, tenorMonths: d.tenorMonths, purpose: d.purpose, documentIds })
        .expect(201);
      expect(res.body.decision).toBeTruthy();
      const view = await ctx.http().get(`/applications/${res.body.id}`).set(auth(paolo)).expect(200);
      const actions = view.body.history.map((h: { action: string }) => h.action);
      expect(actions).toContain('Created from Partner spreadsheet, row 2');
      const history = await draftHistory(d.id);
      expect(history[history.length - 1]).toMatchObject({ action: 'Submitted', from_status: 'DRAFT', to_status: 'SUBMITTED' });
      expect(await count('application_draft')).toBe(0);
    });

    it('Flagged draft still checked', async () => {
      const imported = await upload(csv('Celia Bautista,1988-08-23,Cordillera Foods,52000,6000,PL,750000,24,Tuition')).expect(201);
      const d = imported.body.drafts[0];
      // The draft has no amount; submitting the partner's amount again is refused by the unchanged product-limit check.
      await ctx.http().post(`/applications/drafts/${d.id}/submit`).set(auth(paolo))
        .send({ applicantId: d.applicant.id, productId: d.product.id, amount: 75_000_000, tenorMonths: 24, purpose: 'Tuition' })
        .expect(422);
      expect(await count('application_draft')).toBe(1);
      expect(await applicationCount(ctx.ds)).toBe(0);
    });
  });
});

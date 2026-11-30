import { INestApplication } from '@nestjs/common';
import { Test, TestingModuleBuilder } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { DocumentType, SEED, seed } from '@wb-lending/base';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/setup';

process.env.JWT_SECRET ??= 'test-secret';

export interface TestCtx {
  app: INestApplication;
  ds: DataSource;
  http: () => ReturnType<typeof request>;
}

/**
 * Boots the real app against DATABASE_URL_TEST, migrates, clears case data and seeds catalog data
 * (no demo cases). `override` lets a test swap providers, e.g. to inject a failing bureau.
 */
export async function createTestApp(override?: (b: TestingModuleBuilder) => TestingModuleBuilder): Promise<TestCtx> {
  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (override) builder = override(builder);
  const moduleRef = await builder.compile();
  const app = configureApp(moduleRef.createNestApplication());
  await app.init();
  const ds = app.get(DataSource);
  await ds.runMigrations();
  await resetCases(ds);
  await seed(ds);
  return { app, ds, http: () => request(app.getHttpServer()) };
}

/** TRUNCATE bypasses the row-level append-only triggers; test-only. CASCADE also clears decision_record. */
export async function resetCases(ds: DataSource) {
  await ds.query('TRUNCATE draft_history, intake_batch, admin_audit, integration_call, activity_history, idempotency_record, document, application_draft, application RESTART IDENTITY CASCADE');
  await ds.query('UPDATE tenant_module SET enabled = true, updated_at = now()');
}

/** Borrower demo sign-in (portal): returns the access token for a seeded applicant. */
export async function borrowerToken(ctx: TestCtx, applicantId: string): Promise<string> {
  const res = await ctx.http().post('/portal/auth/demo-login').send({ applicantId }).expect(200);
  return res.body.accessToken;
}

/** Uploads a document as a borrower (portal upload). */
export async function uploadPortalDocument(ctx: TestCtx, token: string, type: DocumentType | string = DocumentType.GOVERNMENT_ID) {
  const res = await ctx
    .http()
    .post('/portal/documents')
    .set('Authorization', `Bearer ${token}`)
    .field('type', type)
    .attach('file', SAMPLE_PDF, `${String(type).toLowerCase()}.pdf`);
  if (res.status !== 201) throw new Error(`portal upload failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as { id: string; type: string; fileName: string; sizeBytes: number; contentType: string };
}

let signSeq = 0;

/**
 * Accepts the borrower's APPROVED offer and signs the agreement (e-sign NORMAL). Existing booking tests call this
 * before preparing booking, since booking now needs SIGNED (borrower-portal task 9.2).
 */
export async function signOffer(ctx: TestCtx, applicationId: string, applicantId: string = SEED.applicant.maria) {
  const token = await borrowerToken(ctx, applicantId);
  const auth = { Authorization: `Bearer ${token}` };
  await ctx.http().post(`/portal/applications/${applicationId}/offer/accept`).set(auth).send({}).expect(200);
  const res = await ctx
    .http()
    .post(`/portal/applications/${applicationId}/sign`)
    .set(auth)
    .set('Idempotency-Key', `test-sign-${Date.now()}-${++signSeq}`)
    .send({ acknowledgeDisclosure: true });
  if (res.status !== 200) throw new Error(`sign failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

export async function tokenFor(ctx: TestCtx, userId: string): Promise<string> {
  const res = await ctx.http().post('/auth/demo-login').send({ userId }).expect(200);
  return res.body.accessToken;
}

export const validApplication = () => ({
  applicantId: SEED.applicant.maria,
  productId: SEED.product.pl,
  amount: 15000000,
  tenorMonths: 24,
  purpose: 'Home renovation',
});

/** Smallest valid files, built from the magic bytes the API checks. Synthetic. */
export const SAMPLE_PDF = Buffer.from(['%PDF-1.4', '% synthetic test file', '%%EOF', ''].join('\n'));
export const SAMPLE_PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('synthetic')]);

/** Uploads one document as the given user (default: a small PDF) and returns the 201 body. */
export async function uploadDocument(
  ctx: TestCtx,
  token: string,
  type: DocumentType | string,
  file: { buffer: Buffer; filename: string } = { buffer: SAMPLE_PDF, filename: `${String(type).toLowerCase()}.pdf` },
) {
  const res = await ctx
    .http()
    .post('/documents')
    .set('Authorization', `Bearer ${token}`)
    .field('type', type)
    .attach('file', file.buffer, file.filename);
  if (res.status !== 201) throw new Error(`document upload failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as { id: string; type: string; fileName: string; sizeBytes: number; contentType: string };
}

/** Uploads both PL documents (Government ID, payslip) and returns their ids. */
export async function uploadRequiredDocs(ctx: TestCtx, token: string): Promise<string[]> {
  return [
    (await uploadDocument(ctx, token, DocumentType.GOVERNMENT_ID)).id,
    (await uploadDocument(ctx, token, DocumentType.PAYSLIP)).id,
  ];
}

/** validApplication() plus freshly uploaded required documents (uploaded as `uploaderToken`, default `token`). */
export async function applicationBody(ctx: TestCtx, token: string, overrides: object = {}, uploaderToken = token) {
  return { ...validApplication(), documentIds: await uploadRequiredDocs(ctx, uploaderToken), ...overrides };
}

/** Uploads the required documents, then POSTs /applications. Returns the response; throws unless it has `expectStatus`. */
export async function createApplicationWithDocs(ctx: TestCtx, token: string, overrides: object = {}, expectStatus = 201) {
  const res = await ctx
    .http()
    .post('/applications')
    .set('Authorization', `Bearer ${token}`)
    .send(await applicationBody(ctx, token, overrides));
  if (res.status !== expectStatus) throw new Error(`expected ${expectStatus}, got ${res.status}: ${JSON.stringify(res.body)}`);
  return res;
}

export async function applicationCount(ds: DataSource): Promise<number> {
  const [{ count }] = await ds.query('SELECT count(*)::int AS count FROM application');
  return count;
}

export { SEED };

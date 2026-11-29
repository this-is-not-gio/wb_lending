import { INestApplication } from '@nestjs/common';
import { Test, TestingModuleBuilder } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { SEED, seed } from '@wb-lending/base';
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
  await ds.query('TRUNCATE activity_history, idempotency_record, application RESTART IDENTITY CASCADE');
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

export async function applicationCount(ds: DataSource): Promise<number> {
  const [{ count }] = await ds.query('SELECT count(*)::int AS count FROM application');
  return count;
}

export { SEED };

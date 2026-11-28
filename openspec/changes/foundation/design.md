# Design

## Context

Empty pnpm + Turborepo workspace with package stubs (`apps/*`, `packages/*`). Rules in ADR-0001 (centavos, backend enforcement, append-only records, problem details). Three feature branches will start from this change in parallel worktrees, so shared wiring must be settled here. Postgres runs in Docker Desktop; where Docker is unavailable, `pnpm db:local` starts an embedded Postgres 16 (`embedded-postgres`, `scripts/local-db.mjs`) on the same port.

## Goals / Non-Goals

**Goals:**
- One command to start the DB, migrate and seed; one to run tests.
- Feature modules can be added later by editing only their own folder plus one migration.

**Non-Goals:**
- Real identity (passwords/SSO), refresh tokens, rate limits beyond defaults.
- Deployment and CI pipelines (separate change).

## Decisions

1. **Layout.** `apps/api` holds only bootstrap (`main.ts`, `app.module.ts`, config). Entities, migrations, seeds and feature modules live in `packages/base/src/<module>/`; guards, decorators, money and problem-details helpers in `packages/core`; service ports in `packages/contracts` (empty now). Matches the AGENTS.md "Where to edit" table. Alternative — everything in `apps/api` — is simpler but makes parallel branches edit the same tree.
2. **Module shells now.** `DecisioningModule`, `ReviewModule`, `BookingModule` exist as empty modules already imported by `AppModule`. Later branches never touch `app.module.ts`.
3. **Demo auth = signed JWT, no password.** `POST /auth/demo-login {userId}` → JWT (HS256, secret from env, 8 h). `JwtAuthGuard` global; `@Roles(...)` + `RolesGuard` per route. Chosen over session cookies for easy API testing; over passwords because the brief asks for "test sign-in or equivalent controlled demo access".
4. **Roles enum:** `LOAN_OFFICER`, `APPROVER`, `LOAN_OPS`, `LOAN_OPS_SUPERVISOR`. Staff rows carry `approvalLimitCentavos` and `allowedGrades` (used later).
5. **Money.** Columns are `bigint` mapped to TS `number` via a transformer that rejects values beyond `Number.MAX_SAFE_INTEGER` (₱90 trillion — far above any loan). `Money` helpers in `packages/core` do add/sub/allocate on integers; `decimal.js` only for rate maths with explicit rounding (ROUND_HALF_UP). Alternative `numeric` + strings: safer range, clumsier API; not needed at these sizes.
6. **Status as string enum column** with an explicit transition helper `transition(app, to, actor, action)` that, inside one DB transaction, updates status and inserts `ActivityHistory`. Later branches add statuses and transitions through this helper only.
7. **Validation split.** DTO shape via class-validator (400). Business limits (product min/max, tenor) checked in the service against the DB product (422). Both mapped to RFC 9457 by a global exception filter.
8. **Seeding.** Idempotent TypeORM seed script (`pnpm --filter @wb-lending/api seed`) using fixed UUIDs, so tests and demos reference stable ids.
9. **Tests.** Jest + Supertest e2e against a real Postgres database `wb_test_<worktree>` (from `DATABASE_URL_TEST`), truncated per suite. Real DB over pg-mem so transactions and bigint behave as in production.
10. **Backoffice.** Next.js 16 App Router, server-side calls to the API with the token in an httpOnly cookie. Role picker on `/login`. Pages: `/cases`, `/cases/new`, `/cases/[id]`. UI only hides actions; the API is the authority.

## Risks / Trade-offs

- [Passwordless sign-in could be mistaken for real auth] → label as "Demo access (simulated)" in UI, README and design notes.
- [bigint→number overflow] → transformer throws above safe-integer range; covered by a unit test.
- [Worktrees sharing one DB corrupt each other's tests] → per-worktree `DATABASE_URL`/`DATABASE_URL_TEST`, documented in README.
- [Docker not available on a reviewer machine] → README also documents a native-Postgres path.

## Migration Plan

New project; first migration creates `staff`, `product`, `applicant`, `application`, `activity_history`. Rollback = drop the database.

## Review notes
- `activity_history` has a `BEFORE UPDATE OR DELETE` trigger: append-only is enforced in the database too, beyond the API-only spec requirement (defence in depth, ADR R7).
- `TRUNCATE` is deliberately not blocked: e2e test reset uses it. Production DB roles should not hold TRUNCATE privilege.
- `GET /applications` has no paging yet (demo volume is small); paging is a follow-up.

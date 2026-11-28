# Tasks

## 1. Workspace and infrastructure

- [x] 1.1 Add `docker-compose.yml` (Postgres 16, port 5432) and `.env.example` (`DATABASE_URL`, `DATABASE_URL_TEST`, `JWT_SECRET`, `API_URL`) — verify: `docker compose up -d` then `docker compose ps` shows healthy. **Deferred:** files added; Docker is not installed on the dev machine, so the compose health check was not run. Verified instead with embedded Postgres 16 (`pnpm db:local`); all e2e pass on it.
- [x] 1.2 Set up TypeScript build/test configs for `packages/core`, `packages/base`, `packages/contracts`, `apps/api` with workspace deps — verify: `pnpm build` succeeds.

## 2. Core contracts (packages/core)

- [x] 2.1 `Role` enum, `@Roles()` decorator, `CurrentUser` decorator — verify: compiles, used in 4.x.
- [x] 2.2 Money helpers (integer centavos, safe-integer guard, bigint column transformer, decimal.js rounding helper) — verify: Jest unit tests for add, overflow rejection, half-up rounding.
- [x] 2.3 RFC 9457 problem-details exception filter (400 validation with field list, 401, 403, 404, 422, 500 without stack) — verify: unit test per status.

## 3. Data model (packages/base)

- [x] 3.1 Entities `Staff`, `Product`, `Applicant`, `Application`, `ActivityHistory` and first migration — verify: `pnpm --filter @wb-lending/api migration:run` on an empty DB succeeds.
- [x] 3.2 `transition()` helper writing status + history in one transaction — verify: test that a forced history-insert failure leaves status unchanged.
- [x] 3.3 Idempotent seed: 4 staff, product PL, 6 synthetic applicants with fixed UUIDs — verify: running seed twice yields the same row counts.

## 4. API (apps/api)

- [x] 4.1 Bootstrap: config, TypeORM, global validation pipe, problem-details filter, Swagger at `/docs`, empty Decisioning/Review/Booking modules imported — verify: `GET /docs` loads.
- [x] 4.2 `POST /auth/demo-login`, `GET /auth/me`, global JWT guard + RolesGuard — verify: e2e tests for scenarios "Sign in as a seeded user", "Unknown user cannot sign in", "Missing or invalid token".
- [x] 4.3 `GET /products`, `GET /applicants` — verify: e2e for "Product limits are available", "Applicants are listed".
- [x] 4.4 `POST /applications` with DTO + product-limit validation, officer only — verify: e2e for "Valid application is created", "Amount below minimum", "Amount above maximum", "Tenor outside limits", "Fractional or non-numeric amount", "Incomplete application", "Unknown applicant or product", "Non-officer cannot create an application", "Officer can create an application", "Forbidden response body".
- [x] 4.5 `GET /applications` (status filter, newest first) and `GET /applications/:id` with ordered history — verify: e2e for "Data survives refresh", "List order and status filter", "Unknown application", "Creation is recorded", "Ordered history", "No mutation endpoints".

## 5. Backoffice (apps/backoffice)

- [x] 5.1 Next.js 16 + Tailwind 4 + shadcn/ui setup, API client with token cookie — verify: `pnpm --filter @wb-lending/backoffice build` succeeds.
- [x] 5.2 `/login` role picker labelled "Demo access (simulated)" — verify: manual sign-in as each of the 4 users.
- [x] 5.3 `/cases` list and `/cases/[id]` detail with activity history — verify: manual, seeded/new case shows history.
- [x] 5.4 `/cases/new` form (react-hook-form + Zod) showing API problem-details errors; officers only — verify: Vitest for form schema; manual out-of-limit amount shows server error.

## 6. Docs and verification

- [x] 6.1 README: prerequisites, Docker and native Postgres setup, per-worktree DB names, run/seed/test commands, demo users — verify: fresh clone follows README to a running app.
- [x] 6.2 Append AI_LOG entry for this change (context given, what was reviewed/corrected) — verify: entry present.
- [x] 6.3 Full run: `pnpm build && pnpm test` green — verify: command output.

## Workflow follow-up

- Run proposal-verifier, then `/openspec-apply-change foundation`, `/spec-review`, manual test, `/code-review` (fresh session), `/openspec-archive-change`, PR.

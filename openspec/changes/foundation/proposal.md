# Proposal

## Why

Every later change (decisioning, review-approval, booking) needs the same base: a running API with persistent data, signed-in staff roles enforced on the backend, a validated loan application, and a history of every state change. Building this once on `main` before the parallel worktrees start stops them from conflicting on wiring, entities and seeds.

## What Changes

- NestJS API in `apps/api` connected to PostgreSQL 16 through TypeORM, with migrations. Postgres runs via `docker-compose.yml`; each worktree points at its own database through `DATABASE_URL` in `.env`.
- Demo sign-in (LND-PLT staff access): choose one of four seeded staff users and receive a signed token. No passwords — this is controlled demo access, documented as a simulation.
  - Paolo Tan — loan officer
  - Rina Aquino — approver (authority ₱1,000,000, grades A–C; stored now, enforced in `review-approval`)
  - Marco Bautista — loan operations (booking maker)
  - Ella Reyes — loan operations supervisor (booking checker)
- Backend role guard on every endpoint; requests outside a role's permissions return 403.
- Seeded personal-loan product PL: ₱20,000–₱500,000, 6–36 months, auto-approve limit ₱300,000 (all stored as integer centavos).
- Seeded synthetic applicants: Maria Santos (F1), Joel Reyes (F2), a sanctions-match applicant, a high debt-to-income applicant, a grey-zone applicant and an above-auto-limit applicant.
- Loan officer creates an application for a seeded applicant (LND-PC-002 limits); backend rejects out-of-limit amount/tenor and incomplete input. Applications start in status `SUBMITTED`.
- Listing and detail of applications, visible to all four staff roles (actions stay role-restricted).
- Case activity history: every state change records actor, action, from-status, to-status and timestamp.
- Money helper in `packages/core` (integer centavos; `decimal.js` only for intermediate maths) and RFC 9457 problem-details errors (ADR-0001 R1, R8).
- Empty `decisioning`, `review` and `booking` modules registered in the API so later worktrees only edit their own folder.
- Next.js 16 `apps/backoffice`: role-picker sign-in, case list, new-application form, case detail with activity history.

Out of scope: decision rules and scoring, referral review and approval, booking and disbursement, `apps/web`, `apps/admin`, real authentication (SSO/passwords), deployment.

## Capabilities

### New Capabilities
- `staff-access`: demo sign-in for seeded staff and backend enforcement of which role may see and do what.
- `loan-application`: capturing, validating, persisting and viewing a personal-loan application against a product's limits.
- `case-activity`: the append-only who/what/when history of every application state change.

### Modified Capabilities
_None._

## Impact

- New code: `apps/api`, `apps/backoffice`, `packages/core`, `packages/base` (entities, migrations, seeds).
- New dependencies: NestJS 11, TypeORM 0.3, `pg`, `@nestjs/jwt`, class-validator, `decimal.js`, Swagger, Jest; Next.js 16, Tailwind 4, shadcn/ui, react-hook-form, Zod, Vitest.
- New infrastructure: `docker-compose.yml` (Postgres 16), `.env.example`.
- Later changes depend on the `Application` and `ActivityHistory` entities, the role guard and the module shells defined here.

# WhiteBank Lending MVP

A personal loan from application through automated decision and manual review to booking. Web only, with synthetic data. Every external service is simulated. Requirements are in `docs/CONTEXT.md`, the agent workflow is in `AGENTS.md`, and the rules are in `docs/adr/`.

| Path | What |
|---|---|
| `apps/api` | NestJS 11 API (bootstrap only) — Swagger at `/docs` |
| `apps/backoffice` | Next.js 16 staff console |
| `packages/core` | Roles, guards, money (integer centavos), RFC 9457 errors |
| `packages/base` | Entities, migrations, seed, feature modules |
| `packages/contracts` | Ports for simulated external services |

## Prerequisites
- Node 22 or later, pnpm 9 (`corepack enable`)
- PostgreSQL 16, through **one** of:
  - Docker Desktop: `pnpm db:up` (runs `docker compose up -d`)
  - No Docker: `pnpm db:local`, which runs a real Postgres 16 from npm in the foreground with data in `.pgdata/`. It uses the same port 5432, user `wb`/`wb` and databases `wb_lending` and `wb_test`.
  - Native Postgres: create role `wb`/`wb` and the databases `wb_lending` and `wb_test`.

## Run
```bash
pnpm install
cp .env.example .env                  # edit the ports if 3000/3001 are already in use
pnpm db:local                         # or: pnpm db:up   (in its own terminal)
pnpm build                            # packages must be built before the API runs
pnpm --filter @wb-lending/api db:setup   # migrate + seed (idempotent)
pnpm --filter @wb-lending/api start      # API on $PORT (default 3001)
pnpm --filter @wb-lending/backoffice dev # console on :3000 (API_URL points at the API)
```

## Test
```bash
pnpm test   # unit tests (core, backoffice) + API e2e against DATABASE_URL_TEST
```
The API end-to-end tests run against a real Postgres. They migrate the test database and truncate the case tables on every run.

## Worktrees
Each worktree needs its own `.env` with its own database names, for example `wb_lending_booking` and `wb_test_booking`. Create those databases once. Parallel branches must never share a test database.

## Previewing several worktrees
`pnpm preview` (run inside any worktree) starts that worktree's API, staff console and borrower portal on free ports (3100+ / 3200+ / 3300+), registers them, and opens the **preview hub** at http://localhost:4000. The hub has one tab per running worktree (Alt+1..9 to switch, ↻ reload, ↗ pop out, ■ stop). Each worktree uses its own `.env` database. `pnpm preview:list` shows what is running; `pnpm preview:down` stops this worktree's stack. Logs and the registry live in `~/.wb-preview`. Needs `pnpm install` in the worktree and Postgres running. A `SessionStart` hook in `.claude/settings.json` runs this automatically when a Claude session starts on a `feat/*` branch (other branches are skipped).

## Demo users (Demo access, simulated: there are no passwords)
| User | Role | id |
|---|---|---|
| Paolo Tan | Loan officer | `00000000-0000-4000-8000-000000000001` |
| Rina Aquino | Approver (₱1,000,000, grades A–C) | `…0002` |
| Marco Bautista | Loan operations (booking maker) | `…0003` |
| Ella Reyes | Loan ops supervisor (booking checker) | `…0004` |
| Leo Santiago | Tenant administrator (configuration maker/checker) | `…0009` |
| Celia Ortiz | Credit risk (configuration maker/checker) | `…0011` |

Sign in through `POST /auth/demo-login {"userId": "<id>"}` or the console's role picker. Every other endpoint needs `Authorization: Bearer <token>`.

## Automated decision and the bureau switch
Every submitted application is decided in the same request: `APPROVED`, `REFERRED` or `DECLINED`, with an immutable decision record (`GET /applications/:id` → `decision`). If the decision step fails, the case stays `SUBMITTED` and the officer retries with `POST /applications/:id/decision` (safe to repeat).

The credit bureau is simulated. Its failure mode is `NORMAL`, `OUTAGE` or `TIMEOUT`; with an outage or timeout, any case without a knockout is **referred** (`BUREAU_UNAVAILABLE`), never declined.
- Start-up mode: `BUREAU_MODE` (default `NORMAL`). Wait before giving up: `BUREAU_TIMEOUT_MS` (default `2000`).
- Live switch: `GET/PUT /simulators/credit-bureau` with `{"mode": "OUTAGE"}`. Any signed-in staff member can use it (demo tool); a change lasts until the API restarts.
- Re-run `pnpm --filter @wb-lending/api seed` on any database seeded before this change: it adds the "Decision engine" actor that decisions need (without it every decision fails and cases stay `SUBMITTED`).
- `pnpm --filter @wb-lending/api seed` also creates six demo cases (Maria Santos approved, Joel Reyes referred, and four more) when no applications exist.

## Referral review (F2)
A `REFERRED` case goes to manual review. Every call needs a staff token; roles, authority and maker-checker are enforced by the API.
- `POST /applications/:id/recommendation` (loan officer): `{"action":"APPROVE"|"DECLINE"|"COUNTER_OFFER","reasonCode":"RR_…","note":"…","amount":12000000,"tenorMonths":36}`. A reason code is always required (`RR_OTHER` also needs a note). A counter-offer must be inside product limits and at most the requested amount. The case becomes `PENDING_APPROVAL`.
- `POST /applications/:id/approval` (approver): `{"action":"APPROVE"|"DECLINE"|"RETURN","note":"…"}` (`RETURN` needs a note and sends the case back to `REFERRED`). Approving is refused with 403 `/problems/authority-breach` (`ABOVE_AUTHORITY`, `GRADE_NOT_ALLOWED`, `NO_GRADE`; hint "Route to credit committee.") or 403 `/problems/maker-checker` if the approver made the recommendation.
- `GET /applications/:id` adds `reviewActions` and, once approved, `approvedTerms` (amount, tenor, grade, `monthlyPaymentCentavos`).
- Demo: Paolo Tan counter-offers Joel Reyes (612 C) at ₱120,000 over 36 months, then Rina Aquino approves it (within her ₱1,000,000 authority).

## Credit committee
When an approver's own approval is blocked (`ABOVE_AUTHORITY`, `GRADE_NOT_ALLOWED`, `NO_GRADE`) they can route the case to credit committee. Role, membership, maker-checker and quorum are enforced by the API.
- `POST /applications/:id/committee` (approver): `{"note":"…"}` (note required). Only a `PENDING_APPROVAL` case whose approval is blocked; moves it to `PENDING_COMMITTEE`. 422 if the approver may approve it, 409 in another status.
- `POST /applications/:id/committee/votes` (committee member): `{"vote":"APPROVE"|"APPROVE_WITH_CONDITIONS"|"DECLINE","conditions":"…","note":"…"}` (conditions required to approve with conditions, note to decline). One vote per member (409), 403 for non-members and for the officer who made the recommendation. 2 approvals approve the case (priced at grade E when it has no grade); once 2 approvals are out of reach it is declined. The resolution stores the minutes.
- `GET /committee` (approver): `{ waiting, resolved }` agenda with votes so far. `GET /applications/:id` adds `committee` (routing, members and votes, resolution with minutes).
- Members: Rina Aquino, Jose Santos and Maria Villareal (seeded). The seed also creates Nina Castillo, referred during a bureau outage and recommended by Paolo, so the demo starts at Rina's blocked approval. Backoffice: **Credit committee** in the approver sidebar (`/committee`).

## Money
Every amount is integer centavos in the database, domain and API. `decimal.js` is used only for intermediate rate maths, rounded half-up. When an amount is split across installments, the remainder goes to the last one.

## Borrower portal and e-sign (apps/web)

`pnpm preview` also starts the **borrower portal** (a third process, free port from 3300; the hub's Portal button switches to it). Borrowers sign in by picking a seeded applicant (demo access, no password); borrower tokens reach only `/portal/*` and only their own applications, and every staff route answers them 403.

Demo walkthrough:
1. Portal: sign in as **Maria Santos** → New application (₱150,000.00, 24 months, upload Government ID and payslip, tick the three consents) → the application page shows **Offer ready**.
2. Accept the offer → **Sign your agreement** → read the agreement, tick the disclosure, Sign → **Signed, preparing your loan**, with a signature certificate.
3. Optional: as tenant administrator Leo, set the **E-signature** switch on the Integrations screen (or `PUT /simulators/e-sign`) to `OUTAGE` before step 2's Sign. The portal answers 503 "E-signature is unavailable. Please try again later."; restore to `NORMAL` and press Retry (the same `Idempotency-Key` is reused, so the retry signs once).
4. Console: **Marco Bautista** prepares the booking (only `SIGNED` cases are bookable), **Ella Reyes** confirms it.
5. **Joel Reyes** with an open information request: sign in to the portal, open the case, upload a document and send the response; the officer's case page shows when and what he sent.

Start-up mode for the e-sign simulator: `ESIGN_MODE` (default `NORMAL`; same `NORMAL | OUTAGE | TIMEOUT` as the other simulators). The API's portal routes: `POST /portal/auth/demo-login`, `GET /portal/auth/applicants`, `POST /portal/documents`, `POST/GET /portal/applications`, `GET /portal/applications/:id`, `POST /portal/applications/:id/info-response`, `.../offer/accept`, `.../offer/decline`, `GET .../agreement`, `POST .../sign` (needs `Idempotency-Key`).

## Booking and the core banking / disbursement switches

## Product and policy configuration
Loan products and the credit-policy rule set are versioned and edited under maker-checker (backoffice **Configuration → Products** and **Policies**, API `/config/...`). Sign in as Leo Santiago or Celia Ortiz; Diane Yu (compliance) can read but not change.
- **Draft, review, publish:** create a draft of a product (or a new product, or a rule-set draft), edit it, submit it, and a *different* configuration user approves and publishes it or returns it. The author cannot approve their own change (403, enforced in the API). One open draft per product and one for rule sets; a published version is never edited. Every step is in the audit log (`/admin/audit`).
- **What a product version holds:** name, core-banking reference, amount and tenor limits and the auto-approval limit (money in integer centavos; the form takes pesos), required documents, decision bands (decline below / approve from score) and the published rule-set version it uses. A new product is usable for applications only after it is published.
- **What a rule set holds:** age range, DTI cap (basis points), income-mismatch threshold (percent) and an on/off switch for each referral rule (`dti`, `mismatch`, `thin`, `limit`). The knockout rules (age, sanctions, default) are always on. A new rule set changes nothing until a product version adopts it.
- **Pinning:** an application records the product version it was created on and is decided, and counter-offered, against that version even after a newer one is published. Seeded data is PL v6 on rule set v4 (bands 600/700, auto-approval limit ₱300,000), so existing demo outcomes are unchanged.
- Out of scope: approval matrix, pricing grid, form fields, campaigns, export/import, a custom rule builder and scorecard editing.

## AML screening and what happens when it is down
Sanctions screening is a simulated service (`AmlScreening` port) that runs in parallel with the bureau on every decision and again before every disbursement. Its failure mode is `NORMAL`, `OUTAGE` or `TIMEOUT`.
- Start-up mode: `AML_SCREENING_MODE` (default `NORMAL`). Per try: `SCREENING_TIMEOUT_MS` (default `3000`); retries: `SCREENING_RETRIES` (default `2`). After 5 unavailable results in a row the circuit opens for 60 s; setting the mode resets it.
- Live switch: `GET/PUT /simulators/aml-screening` (tenant administrator only, audited).
- **Decision:** screening down means the case is **referred** (`AML_UNAVAILABLE`), never auto-approved. Another knockout or a score below the cut-off still declines.
- **Hold:** approval (approver or committee) answers 422 `SCREENING_REQUIRED` until the case is screened. Loan officers and approvers can re-run screening (`POST /applications/:id/screening`), record a manual clearance with a note (`POST /applications/:id/screening/manual-clearance`; whoever clears cannot approve), or decline. A match blocks approval (`SANCTIONS_MATCH`).
- **Before disbursement:** booking confirm screens again. Down: 503 and the case goes to booking exceptions (retry with a new key once restored). Match: 422, no account is opened and no money moves.
- **Everyone sees it:** `GET /integrations/status` lists degraded services; the backoffice shows one banner on every page that counts the outages and steps through them with previous/next arrows. Held cases are listed by `GET /applications?awaiting=aml-screening` and the "Awaiting AML screening" chip on Work queues.

Booking is maker-checker and starts only from a `SIGNED` case (the borrower accepted the offer and e-signed first): loan ops (Marco Bautista) prepares, the ops supervisor (Ella Reyes) confirms or rejects. Both calls need an `Idempotency-Key` header; a repeat returns the original response. If core banking or disbursement fails, confirm returns 503, the case stays `PENDING_CHECKER` with the last error, and the supervisor retries with a new key. Completed steps (account, payout) are not repeated.

Core banking and disbursement are simulated; each has its own failure mode `NORMAL`, `OUTAGE` or `TIMEOUT`.
- Start-up modes: `CORE_BANKING_MODE`, `DISBURSEMENT_MODE` (default `NORMAL`). Wait before giving up: `CORE_TIMEOUT_MS` (default `2000`, used for both services).
- Live switches: `GET/PUT /simulators/core-banking` and `GET/PUT /simulators/disbursement` with `{"mode": "OUTAGE"}`. Any signed-in staff member can use them (demo tool); a change lasts until the API restarts. The case page also shows both switches while a booking is open.
- The simulators keep their state in memory, so after an API restart a retry may get a new simulated account number.

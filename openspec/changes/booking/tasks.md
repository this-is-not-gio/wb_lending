# Tasks

## 1. Contracts and simulators
- [x] 1.1 `CoreBanking`, `Disbursement` ports and `ServiceUnavailableError` in `packages/contracts` (D7) — verify: builds, exported.
- [x] 1.2 Core banking and disbursement simulators: modes, env defaults, timeout race, keyed idempotency — verify: unit tests "Same account on repeat", "Same payout on repeat", "Timeout is bounded".
- [x] 1.3 `GET/PUT /simulators/core-banking` and `/simulators/disbursement` — verify: e2e "Set outage", "Unknown mode", "Not signed in".

## 2. Data
- [x] 2.1 Migration: `booking_request` (partial unique open request — `PENDING` or `CONFIRMING` — per application), `loan_account` (unique application), `installment` (booking_request includes `attempt_started_at`), `disbursement` (unique loan account), `idempotency_record`, statuses `PENDING_CHECKER` and `DISBURSED` in the CHECK — verify: build; e2e run on a fresh DB.
- [x] 2.2 Entities and `ApplicationStatus` additions — verify: build.

## 3. Idempotency
- [x] 3.1 Idempotency interceptor/helper (D4): required header, stored response, hash check — verify: e2e "Missing key", "Repeat confirm", "Key reused with a different body", "Same key while in progress", "Same key after a failure replays it"; unit test for stale `IN_PROGRESS` takeover.

## 4. Booking service
- [x] 4.1 Prepare (D1, D2): row lock, status check, frozen terms from `approvedTerms`, first due date — verify: e2e "F1 prepare", "F2 prepare uses the counter-offer", "Prepare on wrong status".
- [x] 4.2 Confirm (D5, D6): steps 1–5, schedule total assertion, net disbursement — verify: e2e "F1 confirm", "F2 schedule totals", "Concurrent confirms".
- [x] 4.3 Reject with note — verify: e2e "Reject", "Reject needs a note".
- [x] 4.4 Maker-checker (D3) — verify: e2e "Preparer cannot check".
- [x] 4.5 Failure handling and retry — verify: e2e "Core banking outage, then retry", "Disbursement fails after the account is opened", "Reject during or after a failed confirm" (retries run immediately, no wait).
- [x] 4.6 History rows — verify: e2e "F1 history".

## 5. API and console
- [x] 5.1 Endpoints with role guards — verify: e2e "Only loan ops prepares", "Only supervisors check".
- [x] 5.2 `GET /applications/:id` adds booking request, loan account, schedule, disbursement; list filter new statuses — verify: e2e "Disbursed filter"; existing loan-application e2e still pass.
- [x] 5.3 Backoffice booking panel, schedule table, simulator switches, idempotency key per action — verify: Vitest for schedule formatting and key reuse; manual "Booked case page": run F1 and F2 to `DISBURSED`, and the outage → retry demo.

## 6. Docs
- [x] 6.1 README: simulator switches and env vars; `.env.example` — verify: present.
- [x] 6.2 CONTEXT Assumptions: offer acceptance assumed after approval; first due date rule; net disbursement; in-memory simulator limitation; concurrency limits from design Risks (one open request, one confirm in flight, 30 s stuck-confirm recovery, no reject after any failed confirm, including a core outage with no account). Tick the Booking checkboxes when done.
- [x] 6.3 AI_LOG row for any verifier finding fixed.

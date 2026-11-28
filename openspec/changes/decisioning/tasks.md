# Tasks

## 1. Contracts and simulator
- [x] 1.1 `CreditBureau` port + `BureauUnavailableError` in `packages/contracts` — verify: builds, exported.
- [x] 1.2 Bureau simulator with `NORMAL`/`OUTAGE`/`TIMEOUT`, mode from `BUREAU_MODE`, timeout race with `BUREAU_TIMEOUT_MS` — verify: unit tests for each mode; timeout with `BUREAU_TIMEOUT_MS=300` reports unavailable between 300 and 800 ms.

## 2. Data
- [x] 2.1 Migration: `decision_record` table (D5), unique `application_id`, append-only trigger, status CHECK with new statuses, `SYSTEM` role allowed — verify: e2e "Database rejects edits".
- [x] 2.2 `DecisionRecord` entity, `ApplicationStatus` += APPROVED/REFERRED/DECLINED, `Role.SYSTEM` — verify: build.
- [x] 2.3 Seed "Decision engine" actor; demo login refuses it and the sign-in list hides it — verify: e2e "Decision engine cannot sign in", "Sign-in list shows only people".
- [x] 2.4 Align seeded applicant facts with engine fixtures (D9) — verify: seeded scores match spec.

## 3. Decision service
- [x] 3.1 `DecisioningService.decide(applicationId)`: bureau call outside tx → build `DecisionInput` → `decide()` → one tx: insert record, `transition()`, history — verify: e2e F1, F2, sanctions, above-limit.
- [x] 3.2 Call it after create (D1); failure leaves `SUBMITTED` and still 201 — verify: e2e "Decision fails after the application is saved", "All or nothing"; update foundation e2e "Valid application is created" and "List order and status filter".
- [x] 3.3 Outage/timeout handling — verify: e2e "Outage refers", "Timeout refers", "Knockout during outage still declines".
- [x] 3.4 Reproducibility — verify: test re-runs `decide()` on stored snapshot, compares.

## 4. API
- [x] 4.1 `GET /applications/:id` includes decision record — verify: e2e "Record shown with the case".
- [x] 4.2 `POST /applications/:id/decision` retry with row lock (D3), officer only — verify: e2e retry, repeat, wrong role, no mutation endpoints.
- [x] 4.3 `GET/PUT /simulators/credit-bureau` — verify: e2e set outage, unknown mode, not signed in, default.

## 5. Seed and console
- [x] 5.1 Seed six demo applications via the service, idempotent — verify: e2e "Seeded outcomes", "Idempotent seed".
- [ ] 5.2 Backoffice: statuses, decision panel on case page — verify: Vitest for panel formatting (centavos, PD); manual: F1 and F2 cases show score, grade, reasons. (Vitest part done; manual browser check still to do)
- [ ] 5.3 Manual: set bureau to OUTAGE, submit Maria, case shows REFERRED + BUREAU_UNAVAILABLE.

## 6. Docs
- [x] 6.1 README: bureau switch, `BUREAU_MODE`/`BUREAU_TIMEOUT_MS`; `.env.example` — verify: present.
- [x] 6.2 AI_LOG row (verifier REJECT fixed: spec contradictions, seed vs fixture scores); CONTEXT Assumptions: bureau switch open to all staff, seeded facts aligned to fixtures; Automated decision checkboxes ticked when done.

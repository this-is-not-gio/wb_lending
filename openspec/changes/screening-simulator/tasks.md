## 0. Preconditions
- [x] 0.1 Confirm `integrations-console` is merged into main (registry, `AdminService.setMode`, `CallRecorder`, `ServiceUnavailableError.kind`) and merge main into this branch. Stop and report if it is not

## 1. Contracts and simulator
> Partly written in the worktree before this revision (port in `packages/contracts/src/index.ts`, untracked `packages/base/src/screening/screening.simulator.ts` + spec). Check them against design 1-3 and 12 before ticking.
- [x] 1.1 `packages/contracts`: `AmlScreening`, `ScreeningResult`; export them
- [x] 1.2 `packages/base/src/screening/screening.simulator.ts`: `ScreeningSimulator`, `AML_SCREENING` token, `screeningTimeoutMs`, `fetchScreeningResult` (design decisions 1–3)
- [x] 1.4 Retry and circuit breaker in `fetchScreeningResult` (design 12): `SCREENING_TIMEOUT_MS` default 3000, `SCREENING_RETRIES` default 2, backoff 200/400 ms, open after 5 unavailable in a row for 60 s, `resetBreaker()` called by `AdminService.setMode('aml-screening', ...)`
- [x] 1.3 Unit tests (`screening.simulator.spec.ts`): Scenarios "Match returned", "No match returned", "Outage", "Timeout bounded" (300 ms bound, 300–800 ms), "Default mode", and that an unexpected error is rethrown; plus "Recovers on retry", "Circuit opens", "Restore resets the circuit" (inject a clock or short durations)

## 2. Engine
- [x] 2.1 `engine/types.ts` optional `screening`; `engine/reason-codes.ts` `AML_UNAVAILABLE`
- [x] 2.2 `engine/decide.ts`: omit the sanctions knockout when unavailable, add the `screening` referral rule only when `input.screening` is present (design decision 5); `ApplicantFacts.sanctionsMatch` becomes `boolean | null`
- [x] 2.3 `decide.spec.ts`: Scenarios "Outage on a clean applicant", "Outage does not mask another knockout", "Outage with a low score", "Both services unavailable", "Sanctions match still declines", plus a property test that unavailable screening never yields `APPROVE`; all existing fixtures still pass unchanged, and replaying a stored old-shape snapshot (no `screening` field) through `decide()` deep-equals its stored result (the "Reproducible" and "Replay from snapshot" scenarios)

## 3. Service and API
- [x] 3.1 `DecisioningService.decide`: call screening in parallel with the bureau, wrap both in `CallRecorder.record`, build the input per design decision 4; test that an unexpected error from either call rejects `decide()` and stores no record
- [x] 3.2 `ScreeningController` `GET/PUT /simulators/aml-screening` (TENANT_ADMIN, through `AdminService.setMode`); register the provider and the registry descriptor (design decision 7); `AML_SCREENING_MODE` in `.env.example` and README env table
- [x] 3.3 `apps/api/test/aml-screening.spec.ts`: Scenarios "Leo sets outage", "Other roles refused", "Unknown mode", "Listed with fallback", "Outage logged", "Snapshot records the screening result" (and an old-shaped record is read as available), plus end to end: Leo sets `OUTAGE`, Paolo submits Maria → `REFERRED` with `AML_UNAVAILABLE`, history row written; restore → a new submission is auto-approved as before
- [x] 3.4 Existing `decisioning.spec.ts`, `credit-decision` and the `integrations-console` e2e tests still pass (that spec must not assert an exact adapter count); seeded cases are unchanged (check `AML_SCREENING_MODE` is unset in test setup)

## 3b. Hold, reviewer actions and disbursement
- [x] 3b.1 Migration `1765900000000-ScreeningCheck` and `ScreeningCheck` entity (design 9): insert-only; `DecisioningService.decide` inserts the `DECISION` row in the decision transaction
- [x] 3b.2 `assertScreened` (design 9) called in `ReviewService.approve` and the committee approval path; problem codes `SCREENING_REQUIRED`, `SANCTIONS_MATCH`, `SAME_PERSON_CLEARANCE` with hints
- [x] 3b.3 `POST /applications/:id/screening` and `/screening/manual-clearance` (design 10): roles, statuses, note validation, history rows, no status change
- [x] 3b.4 `BookingService.confirm` screens first on every attempt and stores a `PRE_DISBURSEMENT` check (design 11)
- [x] 3b.5 `GET /integrations/status` (`@AnySignedIn()`) and `GET /applications?awaiting=aml-screening`; `awaitingCount` on the `aml-screening` integrations row (design 13, 14)
- [x] 3b.6 e2e `apps/api/test/aml-screening.spec.ts` (extend): referral-review scenarios "Held case cannot be approved", "Approved after a clear re-screen", "Match blocks approval", "Clearer cannot approve", "Committee path is gated", "Re-run while still down", "Re-run after restore", "Manual clearance needs a note", "A match cannot be cleared by hand", "Other roles refused"; status scenarios "Officer sees the outage", "All healthy"; "Held cases listed"
- [x] 3b.7 e2e in the booking suite: "Outage before disbursement", "Retry after restore", "Match before disbursement"; existing `review-approval`, `credit-committee`, `booking`, `booking-workspace` suites still pass

## 4. Backoffice
- [x] 4.1 `lib/decision.ts` and `lib/checks.ts` (read `inputSnapshot.screening.status`): label for the `screening` rule, sanctions row "Unavailable" when the snapshot says so, reason text; types for the optional `screening` field
- [x] 4.2 Checks table and rule results show the unavailable state (design decision 8); no new colours
- [x] 4.3 `decision.test.ts` and the Checks table test: Scenarios "Screening outage" (banner, reason, "Unavailable" check) and the existing sanctions "Match" scenario
- [x] 4.5 Case page hold banner with "Re-run screening" and "Record manual clearance" (note dialog) for loan officers and approvers; Approve disabled with the reason; match banner (case-view "Screening hold on the case page")
- [x] 4.6 App shell degraded-service banner from `GET /integrations/status` (on every page load; one banner for all outages, stepped through with previous/next); referral queue "Awaiting AML screening" filter chip
- [x] 4.7 Tests: "Held case", "Manual clearance recorded", shell banner, filter chip
- [x] 4.4 Integrations screen test: Scenario "Banner on the screen" with a fixture row for `aml-screening`

## 5. Verify
- [x] 5.1 `pnpm test` and `pnpm build` pass
- [x] 5.2 Manual with `pnpm preview`: Leo sets AML screening to Outage -> banner on every page for Paolo; Paolo submits Maria -> referred "AML screening unavailable", call log shows `aml-screening` `OUTAGE` rows; Rina's approve is refused (held); Paolo re-runs (still unavailable); Leo restores -> Maria shows under "Awaiting AML screening"; Paolo re-runs -> clear; Rina approves; Marco prepares, Leo sets Outage, Ella confirms -> booking exception; restore, Ella retries -> disbursed once. Second case: Paolo records a manual clearance, Paolo cannot be the one to approve, Rina approves. Carlos Mendoza still declines for sanctions
- [x] 5.3 `docs/CONTEXT.md` Assumptions: tick the KYC/AML service item; the hold rule and reviewer choices; breaker numbers (3 s, 2 retries, 5 failures / 60 s) as assumptions since the PRD gives none; no manual clearance at booking; fallbacks for services not built, from the prototype's "If unavailable" column: eKYC -> verify at the branch, fraud signals -> continue and flag the case, e-sign -> wet signature at the branch (C3), OCR -> manual entry, secondary bureau -> not built. `docs/AI_LOG.md`: why an outage refers rather than declines, why a low score still declines, and the correction from "refer only" to "hold until screened" after checking the prototype

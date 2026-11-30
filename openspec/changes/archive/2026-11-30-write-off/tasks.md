# Tasks

## 1. Contracts and pure rules
- [x] 1.1 Shared types in `packages/contracts`: `WriteOffStatus`, `WriteOffView`, `RecommendWriteOffBody`, `RejectBody`, `RecoveryBody`, `RecoveryView`
- [x] 1.2 `collections/write-off-rules.ts`: `WRITE_OFF_MIN_DPD = 120`, `canRecommend(dpd)`, the transition table (RECOMMENDED→WRITTEN_OFF, RECOMMENDED→REJECTED), `remaining(amount, recoveries)`
- [x] 1.3 Unit tests: 119 refused and 120 allowed; invalid transitions rejected; remaining after recoveries; a recovery equal to the remaining amount is allowed and 1 centavo more is not

## 2. Schema
- [x] 2.1 Migration `WriteOff`: `write_off_request` with its CHECKs and the partial unique index; `write_off_recovery` with CHECK > 0 and the `forbid_history_change()` trigger; working `down`
- [x] 2.2 `WriteOffRequest` and `WriteOffRecovery` entities
- [x] 2.3 The `assertNotWrittenOff(loanId)` guard and the queue/summary `NOT EXISTS` filter; wire the guard into contact, promise and restructure creation; regression test across all five paths

## 3. API
- [x] 3.1 `recommend` (COLLECTIONS): DPD ≥ 120 (422 `not-eligible`), no live request (422 `write-off-open`), no active restructure (422 `restructure-open`), non-empty reason (400); amount = outstanding principal; runs under the loan lock; history row
- [x] 3.2 `approve`: checks in the order maker-checker → role → status → authority; guarded update to WRITTEN_OFF; history row
- [x] 3.3 `reject` (APPROVER): non-empty reason; RECOMMENDED only (409 otherwise); history row
- [x] 3.4 `recoveries` (COLLECTIONS): `Idempotency-Key` required; input validation (400); WRITTEN_OFF only (409); cap checked under the request lock (422 `recovery-exceeds-balance`); history row
- [x] 3.5 `GET /collections/write-offs?status=` and `/:id` (COLLECTIONS, APPROVER) with recoveries, recovered total and remaining; the loan view gains `writeOff`

## 4. e2e tests (`apps/api/test/write-off.spec.ts`)
- [x] 4.1 Jun recommends Arnel: 201, RECOMMENDED, amount = outstanding principal
- [x] 4.2 Lorna (63 DPD) gives 422 `not-eligible`; loans set by the clock to 119 and 120 DPD give 422 and 201; a second recommendation gives 422 `write-off-open`; a loan at ≥ 120 DPD with a REQUESTED, PROPOSED or APPROVED restructure gives 422 `restructure-open`; an empty reason gives 400; an approver and a loan officer get 403
- [x] 4.3 Jun approving his own recommendation gives 403 `same-maker-checker`; a loan officer gets 403; with Rina's limit lowered in the test below Arnel's amount gives 403 `authority-breach` with `ABOVE_AUTHORITY`, and with grade B removed from her grades gives `GRADE_NOT_ALLOWED`; the request stays RECOMMENDED in each case
- [x] 4.4 Rina approves Arnel: WRITTEN_OFF, gone from the queue, the 90+ summary count reduced; approving again gives 409 `invalid-transition`
- [x] 4.5 After the write-off, logging a contact, recording a promise and creating a restructure request each give 422 `written-off`
- [x] 4.6 Rejecting a RECOMMENDED request with a reason gives REJECTED, and a new recommendation then gives 201; an empty reason gives 400; rejecting a WRITTEN_OFF request gives 409
- [x] 4.7 A ₱15,000 recovery on Arnel gives 201 with recovered 15,000 and remaining = amount − 15,000; the same key again returns the identical response and one row exists; remaining + 1 centavo gives 422 `recovery-exceeds-balance`; a recovery on a RECOMMENDED request gives 409; amount 0, amount 15.5, no key and a future date each give 400; an approver recording a recovery gets 403
- [x] 4.8 Reads: Rina lists `status=RECOMMENDED` and sees Arnel with Jun as recommender; a loan officer gets 403; every transition and recovery wrote an `activity_history` row; updating a recovery row is refused by the trigger
- [x] 4.9 Reset the clock in `afterEach`; the C1–C4 suites stay green

## 5. Backoffice
- [x] 5.1 API client functions and server actions (a fresh `Idempotency-Key` per recovery submit)
- [x] 5.2 The Recommend write-off action on the loan page at DPD ≥ 120; the `/collections/write-offs` list with the Record recovery form
- [x] 5.3 Approver nav entry "Write-offs" and the `/write-offs` tab with Approve / Reject; problem detail and hint shown inline
- [x] 5.4 Component tests: Rina's sidebar shows Write-offs and the tab lists Arnel with Approve and Reject; an `authority-breach` result shows the detail and the committee hint on the row

## 6. Docs and verification
- [x] 6.1 CONTEXT.md assumptions: the write-off amount is outstanding principal only; the write-off is not sent to core; there is no reversal; written-off loans leave collections work; eligibility starts at 120 DPD
- [x] 6.2 `docs/AI_LOG.md` entry: the written-off state is derived from the request rather than stored on the loan; recoveries need an idempotency key while approval does not
- [x] 6.3 `pnpm lint`, `pnpm test`, the backoffice tsc check and the API e2e suite all pass

## Workflow follow-up
- proposal-verifier → apply (builder worktree) → spec-review → code-review → archive → draft PR

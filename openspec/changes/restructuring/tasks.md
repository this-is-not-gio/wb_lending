# Tasks

## 1. Contracts and pure rules
- [ ] 1.1 `CoreBanking.restructureAccount({ accountNumber, restructureRef, schedule })` in `packages/contracts`; shared types `RestructureStatus`, `RestructureView`, `ProposeBody`, `CreateRestructureBody`, `RejectBody`
- [ ] 1.2 `collections/restructure-rules.ts`: `restructureSchedule(...)` and the transition table (REQUESTED→PROPOSED, PROPOSED→APPROVED, APPROVED→BOOKED, REQUESTED/PROPOSED→REJECTED)
- [ ] 1.3 Unit tests: ₱10,000.01 over 3 months gives 3,333.33 / 3,333.33 / 3,333.35; the total equals outstanding for 1–36 months; first due date with the holiday 2027-01-30 and without it 2026-12-30; month-end dates use `addMonths`; invalid transitions are rejected
- [ ] 1.4 `CoreBankingSimulator.restructureAccount`: idempotent per ref, guarded by the switch; unit tests for "same restructure on repeat" and "outage applies"

## 2. Schema and superseded installments
- [ ] 2.1 Migration `Restructuring`: `restructure_request`, partial unique index for active statuses, `installment.superseded_by`; working `down`
- [ ] 2.2 `RestructureRequest` entity; `supersededBy` on `InstallmentRow`
- [ ] 2.3 One installment-loading helper with `superseded_by IS NULL`, used by the queue, summary, account view, contact rules and promise rules; regression test: superseded installments don't count toward DPD, overdue or outstanding
- [ ] 2.4 Seed: `seedTeresaRestructureRequest` (idempotent), called after the C3 seed step

## 3. API
- [ ] 3.1 `POST /simulators/borrower/restructure-requests` (any signed-in staff): creates REQUESTED, with a history row
- [ ] 3.2 `RestructuringService.create / propose`: DPD > 0 check, one active request under the loan lock, preview computed, history row; 400 validation for tenor and holiday
- [ ] 3.3 `approve`: `Idempotency-Key` required (400); maker-checker → role → status → authority order; mark APPROVED, call core outside the transaction, then supersede, insert, BOOKED and history; 503 `/problems/core-unavailable` leaves the request APPROVED; 409 `/problems/restructure-stale` on drift
- [ ] 3.4 `book` (retry) and `reject` (non-empty reason; REQUESTED or PROPOSED only); guarded status updates give 409 `/problems/invalid-transition`
- [ ] 3.5 `GET /collections/restructures?status=` and `/:id` (COLLECTIONS, APPROVER); the account view gains `restructure`

## 4. e2e tests (`apps/api/test/restructuring.spec.ts`)
- [ ] 4.1 The borrower simulator creates REQUESTED on Edwin; Teresa's seeded request is proposed by Jun at 12 months, PROPOSED, with a preview of 12 installments totalling outstanding
- [ ] 4.2 Tenor 0, 37 and 6.5 give 400; an approver or loan officer proposing gets 403; proposing on a non-REQUESTED request gives 409
- [ ] 4.3 A second active request gives 422 `/problems/restructure-open`; a current loan gives 422 `/problems/not-delinquent`
- [ ] 4.4 Jun approving his own proposal gives 403 `/problems/same-maker-checker`; a loan officer gets 403; no key gives 400; a test loan with outstanding above ₱1,000,000 gives 403 `authority-breach` with `ABOVE_AUTHORITY`; the request stays PROPOSED in each case
- [ ] 4.5 Rina approves Teresa: BOOKED, DPD 0, 12 new installments totalling the former outstanding, old unpaid installments superseded, Teresa gone from the queue and the summary count reduced; approving the BOOKED request again with a new key gives 409 `/problems/invalid-transition`
- [ ] 4.6 Same key again returns the identical response and the simulator recorded one restructure
- [ ] 4.7 Core OUTAGE: approve gives 503, the request is APPROVED and the schedule unchanged; switch back to NORMAL, `book` with a new key gives BOOKED with exactly one new schedule; `book` on a PROPOSED or BOOKED request gives 409 `/problems/invalid-transition`
- [ ] 4.8 Reject a PROPOSED request with a reason gives REJECTED; a new collector request on the loan gives 201; an empty reason gives 400; rejecting a BOOKED request gives 409
- [ ] 4.9 Reads: Rina lists `status=PROPOSED` and sees Teresa with the preview and Jun as proposer; a loan officer gets 403; every transition wrote an `activity_history` row
- [ ] 4.10 Reset the clock and the core mode in `afterEach`; the C1–C3 suites stay green

## 5. Backoffice
- [ ] 5.1 API client functions and server actions (a fresh `Idempotency-Key` per click, reused on retry of that click; "Retry booking" is always a new click with a new key, so it does not replay the stored 503)
- [ ] 5.2 `/collections/restructures` list; on the loan page, a `ProposeRestructureForm` with the preview
- [ ] 5.3 Approver nav entry "Restructuring" and the `/restructuring` tab with Approve / Reject / Retry booking; problem detail and hint shown inline
- [ ] 5.4 Component tests: Rina's sidebar shows Restructuring and the tab lists Teresa's PROPOSED request with Approve and Reject; an `authority-breach` result shows the detail and the committee hint on the row

## 6. Docs and verification
- [ ] 6.1 CONTEXT.md assumptions: no interest or fees on restructure (outstanding principal only); the holiday adds one month; superseded installments are kept for history; promises may derive as KEPT after a restructure; the borrower app is simulated by an endpoint open to all staff
- [ ] 6.2 `docs/AI_LOG.md` entry: maker-checker is checked before the role (so a self-approval shows the right reason); the order of core call and DB commit; the outstanding-drift guard
- [ ] 6.3 `pnpm lint`, `pnpm test`, the backoffice tsc check and the API e2e suite all pass

## Workflow follow-up
- proposal-verifier → apply (builder worktree) → spec-review → code-review → archive → draft PR

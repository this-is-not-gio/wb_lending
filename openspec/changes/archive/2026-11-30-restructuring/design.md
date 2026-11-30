# Design

## Context
These are already in place:
- **C1–C3:** compute DPD, overdue and outstanding principal on read from `installment` (`paid_centavos`) using the pure `dpd.ts`. They are timed by the in-memory `BusinessClock`. Contacts are in `collection_activity`, and promises are in `promise_to_pay`.
- **Booking:** provides
  - `IdempotencyService.run(key, endpoint, actor, body, url, fn)`: replays a stored response and refuses a reused key with a different body
  - `canApprove(staff, amount, grade)` and `assertMakerChecker(maker, checker)`
  - the `CoreBanking` port with `CoreBankingSimulator` (a `Switchable` with NORMAL, OUTAGE and TIMEOUT)
  - `callWithTimeout`, which runs outside DB transactions
  - `buildSchedule`, which puts the remainder on the last installment
- **Seed staff:** Rina Aquino is APPROVER with a ₱1,000,000 limit and grades A–C. Each loan has a `grade`.
- **History:** `activity_history` is keyed by `application_id`, which `loan_account` carries.

## Goals / Non-Goals

**Goals:**
- Pure, unit-tested schedule and transition rules.
- Every transition is guarded in the backend.
- Booking never happens twice: it is idempotent at both the HTTP and the core level.
- A core outage leaves state consistent and retryable.

**Non-Goals:**
- Interest on restructure.
- Committee routing.
- Editing proposals.
- A borrower UI.
- Rescheduling promises.

## Decisions

1. **A `restructure_request` table with a stored status.** Unlike promise status, restructure status is a real workflow state, so it is stored.

   Columns:
   - `id`, `loan_account_id`
   - `source` (BORROWER | COLLECTOR), `reason`
   - `status`
   - `tenor_months`, `holiday`
   - `outstanding_principal_centavos`, `preview` jsonb (the installments)
   - `proposed_by`, `proposed_at`
   - `approved_by`, `approved_at`
   - `booked_at`
   - `rejected_by`, `rejected_reason`
   - `created_at`

   Each transition is a guarded `UPDATE ... WHERE status = <expected>`, so a stale transition affects 0 rows and gives 409. Each transition also writes an `activity_history` row with the loan's `application_id`.

   A partial unique index on `(loan_account_id) WHERE status IN ('REQUESTED','PROPOSED','APPROVED')` enforces one active request per loan. Inserts also run under the C2 `loan_account` row lock, so the API can return a clean 422 before the index would fire.

2. **Preview stored at proposal, recomputed at booking.** The preview is computed at proposal time from the outstanding principal and the business date. At booking, the outstanding principal is recomputed. If it differs from the stored value, booking is refused with 409 `/problems/restructure-stale`. There is no repayment posting, so this should not happen, but it guards against silent drift. The approver's authority is checked against the stored outstanding principal, at the loan's `grade`.

   Approve checks run in this order:
   1. maker-checker (the proposer, whatever their role)
   2. role
   3. status
   4. authority

   Because maker-checker comes first, Jun approving his own proposal shows `/problems/same-maker-checker` in the demo.

3. **The schedule is a pure function, `restructureSchedule(outstanding, tenor, holiday, businessDate)`,** in `collections/restructure-rules.ts`:
   - the principal is split as floor(outstanding / tenor), with the remainder on the last installment
   - interest is 0
   - due dates use `addMonths` from `pricing.ts`, starting at + 1 month, or + 2 with the holiday

   Unit tests cover the remainder and the holiday cases.

4. **Superseded installments.** Add `installment.superseded_by uuid NULL REFERENCES restructure_request(id)`. On booking, unpaid installments (`paid_centavos < total`) are given `superseded_by = request.id`. The new installments are inserted with numbers continuing after the current maximum.

   Every C1–C3 read (`dpd`, `overdueCentavos`, `outstandingPrincipalCentavos`, the queue and summary queries, and the contact and promise checks) filters `superseded_by IS NULL`. This is the one cross-cutting change. It is covered by a regression test that the queue and summary exclude the loan after booking.

   Partly paid installments that are superseded keep their `paid_centavos`. Only their unpaid principal is in the outstanding amount.

5. **Booking flow: core first, then commit the DB.** This follows booking's pattern:
   1. `IdempotencyService.run` wraps the whole approve or book call.
   2. In a short transaction, mark the request `APPROVED` (approve only) and commit.
   3. Outside any transaction, call `core.restructureAccount({ accountNumber, restructureRef: request.id, schedule })` through `callWithTimeout`.
   4. On success, in a transaction with a `loan_account` lock, supersede the old installments, insert the new ones, set `BOOKED` and write history.
   5. On `ServiceUnavailableError`, return 503 `/problems/core-unavailable`, with the request left `APPROVED`.

   Core is idempotent per `restructureRef`. A retry after core succeeded but the DB step failed therefore gets the same confirmation, and the DB step is applied once (guarded by `WHERE status = 'APPROVED'`).

6. **Core port change.** Add `restructureAccount(req): Promise<{ confirmation: string }>` to `CoreBanking` in `packages/contracts`. `CoreBankingSimulator` keeps a `Map<restructureRef, confirmation>` and calls `this.guard()`, so the existing switch applies.

7. **Roles and controllers.** A new `RestructuringController` under `/collections/restructures`:
   - list and detail: `@Roles(Role.COLLECTIONS, Role.APPROVER)`
   - propose and create: `COLLECTIONS`
   - approve, book and reject: `APPROVER`, except that maker-checker is checked first in the service before the role guard refuses. For this, approve uses `@Roles(Role.APPROVER, Role.COLLECTIONS)`, and the service throws the right problem for each case. Loan officers are refused by the guard.

   The borrower simulator endpoint lives next to the other simulators. Its history row records the calling staff member, with the action `BORROWER_REQUEST_SIMULATED`.

8. **Promises after a restructure.** Booking brings the overdue amount to 0, so an OPEN promise would derive as KEPT. We accept this for the MVP, since the borrower is cured, and record it as an assumption. No promise rows change.

9. **Backoffice.**
   - `/collections/restructures` is a list with status filters.
   - The loan page has a `ProposeRestructureForm` showing a client-side preview. The preview is only illustrative; the server's preview is the one stored.
   - The approver gets a `/restructuring` route and nav entry. Today Rina's nav shows her review work; this adds a Restructuring entry, with Approve, Reject (reason prompt) and Retry booking.
   - Server actions generate a fresh `Idempotency-Key` per user click, which is reused if that click's request is retried.
   - Problem `detail` and `hint` are shown inline.

10. **Seed.** `seedTeresaRestructureRequest` is idempotent and skips if Teresa has any request. It inserts a `BORROWER` request with status `REQUESTED` and reason "Reduced working hours; requests longer term", plus its history row.

## Risks / Trade-offs
- [Forgetting the `superseded_by IS NULL` filter in one of the C1–C3 queries] → centralise the installment loading in one repository helper, and add a regression test across the queue, the summary, the contact rules and the promise rules.
- [Core succeeds but the DB step fails] → the core call is idempotent per `restructureRef`, and the DB step is guarded by status, so a retry converges.
- [Forgiving the interest on future and overdue installments] → this is a deliberate MVP simplification from the epic, and is recorded in CONTEXT.md.
- [Promises derive as KEPT after a restructure] → recorded as an assumption.

## Migration Plan
Add migration `Restructuring`:
- create `restructure_request` with its CHECK constraints and the partial unique index
- add `installment.superseded_by`

Its `down` drops the column and the table.

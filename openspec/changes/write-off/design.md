# Design

## Context
These are already in place:
- **C1–C4:** DPD, overdue and outstanding principal are computed on read from non-superseded installments, through one helper added in C4. `BusinessClock` (Asia/Manila) gives the business date. Restructure requests are in `restructure_request`.
- **Booking and review:** provide
  - `IdempotencyService.run(...)`
  - `canApprove(staff, amount, grade)`, which returns `ABOVE_AUTHORITY` with the committee hint
  - `assertMakerChecker(maker, checker)`
  - `ProblemException`
- **History:** `activity_history` is keyed by `application_id`, which `loan_account` carries. `forbid_history_change()` protects append-only tables.
- **Seed:**
  - Arnel Pascual: LN-90004, 128 DPD, ₱200,000 original principal with one installment paid (so outstanding principal is below ₱200,000), grade B.
  - Rina Aquino: APPROVER with a ₱1,000,000 limit and grades A–C.
  - The strategy table already says "Review for write-off" for 90+.

## Goals / Non-Goals

**Goals:**
- Pure, unit-tested eligibility and recovery rules.
- Transitions guarded in the backend, with maker-checker.
- A written-off loan disappears from collections work.
- Recoveries are append-only and idempotent.

**Non-Goals:**
- Notifying core banking.
- Reversing a write-off.
- Partial write-off.
- Writing off interest and fees.
- Committee routing.
- Agency placement.

## Decisions
1. **A `write_off_request` table with a stored status.**

   Columns:
   - `id`, `loan_account_id`, `reason`
   - `status` (RECOMMENDED | WRITTEN_OFF | REJECTED)
   - `amount_centavos`
   - `recommended_by`, `recommended_at`
   - `approved_by`, `approved_at`
   - `rejected_by`, `rejected_reason`, `rejected_at`

   Each transition is a guarded `UPDATE ... WHERE status = <expected>`, so a stale transition affects 0 rows and gives 409.

   A partial unique index on `(loan_account_id) WHERE status IN ('RECOMMENDED','WRITTEN_OFF')` allows one live request per loan. Inserts also run under the C2 `loan_account` row lock, so the API returns a clean 422 before the index would fire.

2. **The amount is the outstanding principal at recommendation.** This matches C4, which also works on principal only, and it is the amount authority is checked against, at the loan's `grade`. Unpaid interest is not written off as a separate figure. This is recorded as an assumption.

3. **Eligibility is a pure rule** in `collections/write-off-rules.ts`:
   - `WRITE_OFF_MIN_DPD = 120`, from the epic's strategy table
   - `canRecommend(dpd)`
   - the transition table
   - `remaining(amount, recoveries)`

   Unit tests cover 119 and 120 DPD and the recovery cap.

4. **Approve checks run in the order maker-checker → role → status → authority,** as in C4. The approve route allows both `APPROVER` and `COLLECTIONS`, so a self-approval by Jun shows `/problems/same-maker-checker`. The service refuses any other non-approver with 403.

   Approve calls no external service, so it needs no idempotency key. The guarded update makes a double click give 409.

5. **The written-off state is derived from the request,** not stored in a new `loan_account` column: a loan is written off when it has a `WRITTEN_OFF` request.
   - The queue and summary queries add `NOT EXISTS (... status = 'WRITTEN_OFF')`.
   - Contact, promise and restructure creation call one guard, `assertNotWrittenOff(loanId)`, which gives 422 `/problems/written-off`.

6. **Recoveries go in `write_off_recovery`,** made append-only by `forbid_history_change()`.

   Columns:
   - `id`, `write_off_request_id`
   - `amount_centavos` (CHECK > 0)
   - `received_on` (date)
   - `note`
   - `recorded_by`, `created_at`

   A recovery is inserted under a lock on the request row, so the cap check (amount ≤ remaining) cannot race. The call is wrapped in `IdempotencyService.run`, because a recovery is money received, like repayment posting. Its history row has the action `RECOVERY_RECORDED`.

7. **Roles and controller.** A `WriteOffController` under `/collections/write-offs`, plus `POST /collections/accounts/:id/write-offs`:
   - reads: `COLLECTIONS` and `APPROVER`
   - recommend and recoveries: `COLLECTIONS`
   - reject: `APPROVER`
   - approve: as in decision 4

8. **Backoffice.**
   - The loan page has a Recommend write-off button at DPD ≥ 120, which asks for a reason.
   - `/collections/write-offs` is a list with a status filter, the recovered total and the remaining amount, and a Record recovery form. Each submit sends a fresh `Idempotency-Key`.
   - The approver gets a `/write-offs` route and a "Write-offs" nav entry next to C4's "Restructuring".
   - Problem `detail` and `hint` are shown inline.

9. **Reject has no maker-checker check.** Recommend is `COLLECTIONS`-only and reject is `APPROVER`-only, so the recommender cannot reject by role. A blocking restructure request is one in `REQUESTED`, `PROPOSED` or `APPROVED`.

10. **Seed:** none. Arnel's 128 DPD is enough for Jun to recommend live in the demo.

## Risks / Trade-offs
- [A collections path forgets the written-off check] → one guard function and one query filter, with a regression test across the queue, summary, contacts, promises and restructures.
- [The write-off is not sent to core] → a deliberate MVP simplification, recorded in CONTEXT.md.
- [Arnel's DPD drifts with the seed date] → DPD only grows, so he stays eligible.

## Migration Plan
Add migration `WriteOff`:
- create `write_off_request`, with its CHECK constraints and the partial unique index
- create `write_off_recovery`, with its CHECK constraint and the `forbid_history_change()` trigger

Its `down` drops both tables.

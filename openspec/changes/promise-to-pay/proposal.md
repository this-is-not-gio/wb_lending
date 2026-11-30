# Proposal

## Why
F7 step 2 (see `docs/epics/collections.md`) has Jun Ramos log a call with Teresa Villanueva and record her promise to pay. C2 added the loan collection view and contact logging, but there is no way to record a promise. There is also nothing that flags a borrower who broke one (LND-CLX-004). This slice (C3) adds promises to pay. The amount and date rules are enforced in the backend, and a broken promise shows as "Escalated" in the collector queue. Restructuring (C4) follows.

## What Changes
- **`POST /collections/accounts/:id/promises`** records a promise to pay with `{ amountCentavos, payBy }`. It is timed by the business clock and attributed to the signed-in collector.
- **Promise rules, enforced in the backend:**
  - The amount must be above 0 and no more than the loan's current overdue amount. Otherwise the response is 422 `/problems/promise-amount`.
  - `payBy` must be between the business date and the business date + 14 days, inclusive. Otherwise the response is 422 `/problems/promise-date`.
  - A loan can have only one OPEN promise. A second one is refused with 422 `/problems/promise-open`.
  - A loan with DPD 0 is refused with 422 `/problems/not-delinquent`. An unknown loan gives 404.
  - A badly formed body gives 400. A refused promise is not stored.
- **Status is derived, not stored**, as of the business date:
  - **KEPT**: since the promise was recorded, the overdue amount has come down by at least the promised amount.
  - **BROKEN**: not kept, and `payBy` is before the business date.
  - **OPEN**: otherwise.
- **Recording a promise is not a contact.** It is not subject to contact hours, does not count toward the daily contact limit, and adds no `collection_activity` row.
- **Promises are append-only.** Recording one writes an `activity_history` row (actor, action `PROMISE_RECORDED`, OPEN).
- **Loan collection view** (`GET /collections/accounts/:id`) gains `promises`, newest first, each with amount, pay-by date, status, recorded-by and recorded-at.
- **Collector queue rows** gain `promise` (the latest promise with its status, or null) and `escalated` (true when the latest promise is BROKEN).
- **Only the `COLLECTIONS` role** may record a promise. Every other role gets 403.
- **Backoffice:**
  - The loan page gets a "Promise to pay" panel showing the current promise and its status, and a "Record promise" form with an amount in pesos and a pay-by date.
  - The form is hidden while a promise is OPEN. This is cosmetic only, because the backend decides.
  - API refusals are shown inline.
  - The queue shows an "Escalated" badge and the promise status.
- **Demo seed:**
  - Lorna Medina (63 DPD) gets a promise recorded 10 days before the seed date, due 3 days before it. It is therefore BROKEN, and she shows as Escalated.
  - Teresa has no promise, so the demo can record one.
  - The seed is idempotent.

**Out of scope** for this change:
- Repayment posting. KEPT can only be reached by changing `paid_centavos`, as in the tests (see the epic).
- Cancelling or editing a promise.
- Reminders before the pay-by date.
- Restructuring (C4).
- Write-off (C5).
- Configurable limits.

## Capabilities

### New Capabilities
- `promise-to-pay`: recording promises, the amount, date and one-open rules, derived status, and the Escalated flag.

### Modified Capabilities
- None. The C1 queue and C2 view responses gain fields only. No existing field or permission changes.

## Impact
- **Schema:** migration `PromiseToPay` with an append-only table `promise_to_pay` (the `forbid_history_change()` trigger).
- **API:** a new endpoint on `CollectionsController`, a pure `collections/promise-rules.ts`, and `CollectionsService` changes for the queue and view fields.
- **Seed:** `seedLornaPromise` (idempotent).
- **Backoffice:** a promise panel and form, a server action, and the queue badge.
- **Docs:** CONTEXT.md assumptions and an AI_LOG entry.

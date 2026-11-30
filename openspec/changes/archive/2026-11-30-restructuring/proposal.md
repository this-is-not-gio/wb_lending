# Proposal

## Why
F7 step 3 (see `docs/epics/collections.md`) is the cure for Teresa Villanueva's delinquency:
1. Her restructuring request arrives from the borrower app.
2. Jun Ramos proposes new terms.
3. Rina Aquino approves them.
4. The new schedule is booked in core banking.

This completes the demo (LND-CLX-005, SS-007, WF-005). Today a delinquent loan can be contacted and can carry a promise to pay (C2, C3), but its terms cannot change. This slice (C4) adds a restructuring workflow:
- a different person approves (maker-checker)
- approval is checked against the approver's authority limit
- booking in core banking is idempotent and survives core outages

## What Changes
- **A restructure request on a loan** with:
  - source `BORROWER` (simulated) or `COLLECTOR`
  - a reason
  - a proposed tenor for the remaining balance (1–36 months)
  - an optional one-month payment holiday

  Its status moves REQUESTED → PROPOSED → APPROVED → BOOKED, or to REJECTED. Every transition writes an activity-history row.
- **`POST /simulators/borrower/restructure-requests`** `{ loanAccountId, reason }` stands in for the borrower app and creates a REQUESTED request. Like the other simulators, it is open to any signed-in staff member.
- **Collector proposes (`COLLECTIONS` role):**
  - `POST /collections/restructures/:id/propose` `{ tenorMonths, holiday }` turns a REQUESTED request into PROPOSED.
  - `POST /collections/accounts/:id/restructures` `{ reason, tenorMonths, holiday }` creates a collector-initiated request directly as PROPOSED.
  - Both store a preview: the outstanding principal and the new schedule.
- **Approver decides (`APPROVER` role):**
  - `POST /collections/restructures/:id/approve` with an `Idempotency-Key`. It checks the maker-checker rule (**the proposer can never approve**, 403 `/problems/same-maker-checker`) and the approver's authority on the outstanding principal and the loan's grade (403 `/problems/authority-breach`). It then books the new schedule in core banking. On success the request is BOOKED.
  - If core is in an outage or times out, the request stays APPROVED and the response is 503 (retryable). `POST /collections/restructures/:id/book` with an `Idempotency-Key` retries the booking.
  - A repeated key returns the original response. Nothing is booked twice.
  - `POST /collections/restructures/:id/reject` `{ reason }` gives REJECTED.
- **Booking:**
  - The loan's unpaid installments are closed as superseded.
  - A new schedule over the outstanding principal is added. It has equal installments in integer centavos with the remainder on the last one, and adds no new interest.
  - The first due date is the business date + 1 month, or + 2 months with the holiday.
  - DPD returns to 0, so the loan leaves the collector queue.
- **One active request per loan:** a new request while one is REQUESTED, PROPOSED or APPROVED is refused with 422 `/problems/restructure-open`. Only delinquent loans can have one (422 `/problems/not-delinquent`).
- **Reads:**
  - `GET /collections/restructures?status=` and `GET /collections/restructures/:id` are open to the `COLLECTIONS` and `APPROVER` roles.
  - The C2 loan view gains `restructure`, the loan's latest request.
- **Core banking port** gains `restructureAccount`. It is idempotent per request, and the existing outage and timeout switch applies to it.
- **Backoffice:**
  - A "Restructuring" list for collections.
  - A "Propose" form on the loan page, showing the schedule preview.
  - A "Restructuring" approvals tab for the approver, with Approve, Reject and Retry booking.
  - Refusals are shown inline. Hiding buttons is cosmetic only.
- **Demo seed:** Teresa Villanueva's loan has an open REQUESTED borrower request. It is seeded idempotently.

**Out of scope** for this change:
- Write-off (C5).
- Adding interest or fees on restructure.
- Partial restructures.
- Multiple holiday months.
- A borrower-facing app.
- Editing a proposal (reject it and propose again).
- Credit-committee routing for requests above authority. The approval is blocked, and the existing committee hint is returned.

## Capabilities

### New Capabilities
- `loan-restructuring`: restructure requests, proposals, maker-checker approval within authority, idempotent booking of the new schedule, and its screens.

### Modified Capabilities
- `core-banking-simulator`: adds the idempotent "restructure account" operation, covered by the existing failure switch.

## Impact
- **Contracts:** `CoreBanking.restructureAccount`, plus request and response types for the restructure endpoints.
- **Schema:** migration `Restructuring`:
  - a `restructure_request` table
  - a partial unique index for one active request per loan
  - `installment.superseded_by` (nullable FK)
- **Pure rules:** `collections/restructure-rules.ts` builds the schedule and checks transitions.
- **Collections rules:** the DPD, overdue and outstanding rules (C1–C3) must ignore superseded installments.
- **API:** a new `RestructuringController` and service, and a borrower simulator endpoint. It reuses `IdempotencyService`, `canApprove` and `assertMakerChecker`.
- **Seed:** `seedTeresaRestructureRequest`.
- **Backoffice:** the list, the propose form, the approver tab and its nav entry.
- **Docs:** CONTEXT.md assumptions and an AI_LOG entry.

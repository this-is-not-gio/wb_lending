## Context
- Booking API: `POST /applications/:id/booking` (LOAN_OPS, prepare, `APPROVED` → `PENDING_CHECKER`) and `POST /applications/:id/booking/check` (LOAN_OPS_SUPERVISOR, CONFIRM/REJECT; failure keeps `PENDING_CHECKER` with `booking_request.last_error`), both behind `Idempotency-Key` (`booking.controller.ts`, `booking.service.ts`, `idempotency.service.ts`). Maker-checker is in the service.
- Entities (`booking.entities.ts`): `BookingRequest` (status PENDING/CONFIRMING/COMPLETED/REJECTED, `last_error`, `prepared_by`, `checked_by`, `created_at`), `LoanAccount`, `InstallmentRow`, `DisbursementRecord`.
- `ApplicationService.get` returns `bookingRequest`, `loanAccount`, `schedule`, `disbursement`; `list` supports `status`, `q`, `limit`.
- Backoffice: `cases/[id]/booking-panel.tsx` (prepare/confirm/reject/retry, simulator switches, `IdempotencyKeys` in `lib/booking.ts`). `case-view` moves its interactive part into `components/case/next-action-card.tsx`. `lib/nav.ts` `navItems(role)` returns sidebar entries.
- `application-documents` adds `product.requiredDocuments` and `documents` on `GET /applications/:id`.
- Prototype screens: `#booking`, `#exceptions`, `#disbursements`.

## Goals / Non-Goals
**Goals:** a booking workspace for loan ops and the supervisor; a checklist from real data, enforced in the backend for prepare; one booking actions component shared by the workspace and the case page; exceptions and disbursements lists linking to cases.

**Non-Goals:** e-signing screen; KYC and payout-account checklist items (no data); bank-wide KPIs; tranche disbursements; a new booking state machine (statuses and transitions are unchanged).

## Decisions
1. **Checklist is a pure function in the backend.** `booking-checklist.ts` exports `bookingChecklist(input) → { items: { code, label, passed, detail }[], readyToPrepare: boolean }` with input `{ status, approvedTerms, decision, requiredDocuments, documents, bookingRequest, viewerId }`. Items:
   - `APPROVED_TERMS` "Approved terms" — passed when approved terms exist; detail "₱150,000.00 / 24 months · grade A".
   - `DECISION_RECORD` "Decision record stored" — passed when a decision record exists; detail rule set and scorecard versions.
   - `REQUIRED_DOCUMENTS` "Required documents attached" — passed when every `requiredDocuments` type has an attached document; detail lists the labels, missing ones named ("Missing: Payslip (latest month)").
   - `DIFFERENT_CHECKER` "Checked by a different user" — only when a booking request is `PENDING`; passed when `viewerId !== preparedBy`; detail "Prepared by Marco Bautista".
   `readyToPrepare` = the first three pass. Alternative: compute the checklist in the frontend. Rejected: the non-negotiable says rules live in the backend, and prepare must enforce it.
2. **Prepare enforces it.** In `BookingService.prepare`, after the status check and inside the same transaction, build the checklist; if `readyToPrepare` is false throw `UnprocessableProblem('Booking checklist incomplete.', failedItems.map(i => `${i.label}: ${i.detail}`))`. The `DIFFERENT_CHECKER` item stays informational on the read side; confirm already enforces maker-checker (403) and that is unchanged.
3. **Read side:** `ApplicationService.get` returns `bookingChecklist` computed for the signed-in viewer (`get(id, viewer)`; the controller passes `@CurrentUser()`).
4. **Workspace endpoint:** `GET /booking/workspace` in a new `BookingWorkspaceController` (roles LOAN_OPS, LOAN_OPS_SUPERVISOR; others 403). Response:
   ```
   { counts: { readyToBook, waitingForChecker, exceptions, disbursedToday },
     readyToBook: Row[], waitingForChecker: Row[], exceptions: Row[], disbursed: DisbursedRow[],
     reconciliation: { sentToCore, accountsConfirmed, openExceptions, duplicateAccounts } }
   Row = { applicationId, reference, applicantName, productCode, amount, tenorMonths, grade, enteredStageAt,
           booking: { preparedBy: {id,name}, createdAt, lastError, attemptStartedAt } | null }
   DisbursedRow = { applicationId, reference, applicantName, accountNumber, amount, disbursementReference, disbursedAt }
   ```
   Amounts are the approved (or booked) amount in centavos. A request in CONFIRMING with no `last_error` counts as waiting for checker. Lists ordered oldest stage entry first, each capped at 50. `sentToCore` = booking requests that reached CONFIRMING or COMPLETED or have a `last_error`; `accountsConfirmed` = loan accounts; `openExceptions` = exceptions length; `duplicateAccounts` = applications with more than one loan account (expected 0). `disbursedToday` uses the server's date in Asia/Manila. Queries use the existing repositories in `BookingService` (new method `workspace()`), one query per list.
5. **Shared booking actions:** `components/booking/booking-actions.tsx` (client) takes `{ applicationId, role, status, bookingRequest, simulators, checklist }` and renders prepare (disabled with the failing item labels when `readyToPrepare` is false), confirm/reject/retry and the simulator switches, using the existing server actions and `IdempotencyKeys`. `case-view`'s `next-action-card.tsx` renders it instead of its moved copy; the workspace detail renders the same component. Existing booking tests move to `booking-actions.test.tsx` rather than being deleted.
6. **Booking screen (`app/booking/page.tsx`, server):** fetches the workspace; selection via `?case=<applicationId>`, defaulting to the first row (the supervisor's default is the first waiting row). Layout like the prototype: four count tiles; left column "Ready to book" and "Waiting for checker" tables (applicant + reference, product, amount, waiting time; waiting table adds maker); right column for the selected case:
   - **Case summary card** (`components/booking/case-summary-card.tsx`): reference (mono), applicant, product, approved amount and tenor, grade tile, decision outcome and score, "Open case" link to `/cases/:id`. Data from `GET /applications/:id`.
   - **Pre-booking checklist card** (`components/booking/checklist-card.tsx`): one row per item, pass/fail icon, label, detail.
   - **Booking actions** (decision 5) in a card.
   - No selection / empty lists: "Nothing ready to book", "Nothing waiting for a check" and "Pick a case to book. Select a row to see its checklist."
   Subtitle per role as in the prototype ("Approved loans ready to be created in core banking. A loan operations supervisor checks every booking." / "Check bookings submitted by loan operations. Core creates the loan only after your approval.").
7. **Exceptions screen (`app/booking/exceptions/page.tsx`):** table (applicant + reference, error, failed at, link "Open case") with a Retry button for the supervisor that calls the existing confirm action with a new key (reusing `booking-actions` retry logic via a small `RetryButton` export). Reconciliation card as a key-value list. Empty: "No exceptions. Every booking reconciled with core."
8. **Disbursements screen (`app/disbursements/page.tsx`):** table (borrower + reference linking to the case, loan account number mono, amount, disbursement reference, released time). Empty: "No disbursements yet."
9. **Sidebar:** `navItems(role)` adds, for LOAN_OPS and LOAN_OPS_SUPERVISOR, a group "Closing and booking" with Booking (`/booking`), Booking exceptions (`/booking/exceptions`), Disbursements (`/disbursements`). `NavItem` gains an optional `group` and new icons `book | alert | send`; the sidebar renders groups as labelled sections. `isActive('/booking', '/booking/exceptions')` must be false (exceptions has its own entry), same pattern as `/cases/new`. Hiding is cosmetic; the endpoint enforces roles.
10. **Design system only:** existing shadcn `Card`, `Table`, `Button`, status badges and the case-view grade tile; brand colours and typography.

## Risks / Trade-offs
- Prepare now fails for cases created before documents were required. → Acceptable: only test/demo data; the seed creates cases through the API. Reset the demo DB after merging.
- Two changes in flight touch the case page. → Build after `case-view` and `application-documents` merge (tasks start with a check).
- Workspace query cost. → Four bounded queries, capped at 50 rows; demo volume.
- `disbursedToday` timezone. → Fixed to Asia/Manila; documented in assumptions.

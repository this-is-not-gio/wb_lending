## Why
The prototype gives loan operations their own "Closing and booking" screens: a Booking workspace (ready to book, waiting for checker, a pre-booking checklist per case), Booking exceptions (failed bookings with retry and a reconciliation summary) and Disbursements. Our backoffice only has a booking panel inside each case, so loan ops and the supervisor have to find cases one by one in the work queue. The booking rules already exist in the backend (PRD booking section, LND-BKG; `loan-booking` spec); what is missing is the workspace and a checklist backed by real case data.

## What Changes
- **Booking checklist (backend):** a per-case checklist computed from real data: approved terms present, decision record stored, every document the product requires attached (from `application-documents`), and, for the checker, "prepared by a different user". `GET /applications/:id` returns it as `bookingChecklist`. `POST /applications/:id/booking` (prepare) refuses with 422 when a preparer-side item fails, naming each failed item.
- **Booking workspace API:** `GET /booking/workspace` (LOAN_OPS, LOAN_OPS_SUPERVISOR) returns four lists: ready to book (`APPROVED`), waiting for checker (`PENDING_CHECKER`, no error), exceptions (`PENDING_CHECKER` with a last error), disbursed (`DISBURSED`, with loan account and disbursement), plus counts and a reconciliation summary (bookings sent to core, accounts confirmed, open exceptions, duplicate accounts) from stored data.
- **Booking screen (`/booking`):** count tiles; "Ready to book" and "Waiting for checker" tables; selecting a row shows a **case summary** card (reference, applicant, product, approved amount and tenor, grade, decision outcome and score, link to the case), the **pre-booking checklist** and the **booking actions**.
- **Shared booking actions component:** the interactive booking part (prepare; confirm, reject, retry; simulator switches; idempotency key handling) moves into one component used by both the booking screen and the case page's Next action card, so both behave the same.
- **Booking exceptions (`/booking/exceptions`):** failed bookings (applicant, error, attempts so far, time of last failure) with Retry and a link to the case; reconciliation card.
- **Disbursements (`/disbursements`):** booked loans (borrower, loan account number, amount, disbursement reference, released time) linking to the case.
- **Sidebar:** a "Closing and booking" group with Booking, Booking exceptions and Disbursements for loan ops and the supervisor.

## Capabilities
### New Capabilities
- `booking-workspace`: booking checklist, workspace lists and reconciliation, booking, exceptions and disbursements screens.

### Modified Capabilities
- `loan-booking`: "Loan ops prepares booking" adds the checklist precondition; "Booking panel in the case view" now uses the shared booking actions component.

## Impact
- `packages/base/src/booking/`: `booking-checklist.ts` (pure), workspace query in `booking.service.ts`, `BookingWorkspaceController`; `application.service.ts` `get` returns `bookingChecklist`.
- `apps/api/test`: new `booking-workspace.spec.ts`; `booking.spec.ts` gains the checklist refusal.
- `apps/backoffice`: `app/booking/`, `app/booking/exceptions/`, `app/disbursements/`, `components/booking/`, `lib/nav.ts`, `lib/types.ts`, `lib/api.ts`; the case page's Next action card uses the shared component.
- **Depends on** `case-view` (Next action card) and `application-documents` (documents checklist item). Build after both are merged.
- **Out of scope:** documents and e-signing screen, staged/tranche disbursements, KYC refresh and payout-account verification (no data for them in the MVP, so they are not shown), bank-wide KPI figures, collateral items.

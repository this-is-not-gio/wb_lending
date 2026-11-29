# Proposal

## Why

After `review-approval`, an approved case stops at `APPROVED`. The last step of the MVP flow is booking: loan operations books the approved loan into a (simulated) core banking system, which creates the loan account and repayment schedule, and the funds are disbursed. The PRD requires maker-checker on booking (Marco Bautista prepares, Ella Reyes checks; never the same person), idempotent booking and disbursement (no duplicate accounts or payouts), exact money, and a safe retry when booking fails. This closes F1 (auto-approve → booking) and F2 (approval → booking) and gives the second failure case for the demo. Source: `docs/CONTEXT.md` → Booking, Failure + tests; ADR-0001 R1, R2, R3, R5, R6, R7, R8; LND-WF-005, LND-CMP-011.

## What Changes

- **Prepare booking (maker).** `POST /applications/:id/booking` (loan ops only) on an `APPROVED` case, with an `Idempotency-Key` header. It stores a booking request from the approved terms (amount, tenor, grade, pricing, schedule preview, first due date) and moves the case to `PENDING_CHECKER`.
- **Check booking (checker).** `POST /applications/:id/booking/check` (loan ops supervisor only), with an `Idempotency-Key` header and action `CONFIRM` or `REJECT`. The checker can never be the preparer.
  - `CONFIRM` calls the simulated core banking system to open the loan account with its schedule, then the simulated disbursement service to pay out the net amount (principal − processing fee). The case moves to `DISBURSED`.
  - `REJECT` (note required) sends the case back to `APPROVED` so loan ops can prepare again.
- **Idempotency (R5).** Repeating a request with the same key returns the original response and creates nothing new. The same key with a different body is refused with 422. One loan account per application and one disbursement per loan account are enforced by the database.
- **Simulated core banking and disbursement (R6).** `CoreBanking` and `Disbursement` ports in `packages/contracts`, with simulators that each have a failure switch (`NORMAL`, `OUTAGE`, `TIMEOUT`) and are keyed by application, so a retry never duplicates.
- **Failure and safe retry.** If core banking or disbursement fails, the case stays `PENDING_CHECKER` with the last error shown. The checker retries with a new `Idempotency-Key`. Parts already done (for example the account) are reused, not created again.
- **Switch endpoints.** `GET/PUT /simulators/core-banking` and `GET/PUT /simulators/disbursement`, same rules as the bureau switch.
- **Case view.** `GET /applications/:id` includes the booking request, loan account, schedule and disbursement. The backoffice case page shows a booking panel (prepare, confirm/reject, retry, last error) and the loan account with its schedule.
- **History (R7).** Each status change writes a history row: "Booking prepared", "Booking rejected", "Loan booked and disbursed". A failed attempt writes "Booking failed: <reason>" without a status change.

Out of scope: borrower offer acceptance and e-sign (assumed accepted once approved, recorded in CONTEXT Assumptions), repayments and collections, reversing a disbursement, a general admin page for simulator switches.

## Capabilities

### New Capabilities
- `loan-booking`: prepare and check booking with maker-checker, idempotency, loan account, schedule and disbursement, safe retry.
- `core-banking-simulator`: simulated core banking and disbursement services, their failure switches and switch endpoints.

### Modified Capabilities
- `loan-application`: the list filter gains `PENDING_CHECKER` and `DISBURSED`; the case view gains the booking request, loan account, schedule and disbursement (modifies the `review-approval` version of "Persistence and viewing").

## Impact

- `packages/contracts`: `CoreBanking`, `Disbursement` ports and `ServiceUnavailableError`.
- `packages/base/booking/`: service, controller, entities (`booking_request`, `loan_account`, `installment`, `disbursement`, `idempotency_record`), simulators, migration, problem-details for idempotency conflicts.
- `apps/api`: an e2e test for every Scenario.
- `apps/backoffice`: booking panel, loan account and schedule, simulator switches next to the bureau one.
- Depends on `review-approval` being merged (`approvedTerms`, status `APPROVED` from both paths).

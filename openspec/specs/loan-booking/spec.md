# loan-booking Specification

## Purpose

Book an approved loan into the simulated core banking system and disburse it, with maker-checker, idempotency, exact money and a safe retry.

## Requirements

### Requirement: Loan ops prepares booking
A loan operations user SHALL be able to prepare booking for a `SIGNED` case whose booking checklist is complete (approved terms, decision record, every required document attached). The booking request SHALL freeze the approved terms, pricing and first due date, and the case SHALL move to `PENDING_CHECKER`. Preparing with an incomplete checklist SHALL be refused with 422 naming each failed item, and nothing SHALL change.

#### Scenario: F1 prepare
- **GIVEN** Maria Santos's case is auto-approved (₱150,000.00 / 24, grade A) with her Government ID and payslip attached, and she has accepted the offer and signed the agreement
- **WHEN** Marco Bautista prepares booking with a new `Idempotency-Key`
- **THEN** the response is 200 with status `PENDING_CHECKER` and a booking request with amount 15000000, tenor 24, grade `A`, monthly rate 120 bps and integer centavo totals

#### Scenario: F2 prepare uses the counter-offer
- **GIVEN** Joel Reyes's case was approved at the counter-offer ₱120,000.00 / 36, grade C, and he accepted and signed
- **WHEN** Marco prepares booking
- **THEN** the booking request has amount 12000000, tenor 36, grade `C`

#### Scenario: Prepare on wrong status
- **WHEN** Marco prepares booking on a `REFERRED` case
- **THEN** the response is 409 problem-details

#### Scenario: Approved but not signed
- **WHEN** Marco prepares booking on an `APPROVED` or `OFFER_ACCEPTED` case
- **THEN** the response is 409 problem-details and nothing changes

#### Scenario: Only loan ops prepares
- **WHEN** Paolo Tan, Rina Aquino or Ella Reyes calls prepare
- **THEN** each gets 403 problem-details

#### Scenario: Checklist incomplete
- **GIVEN** a signed PL case with no payslip attached
- **WHEN** Marco prepares booking
- **THEN** the response is 422 naming "Required documents attached" and "Payslip (latest month)", the status stays `SIGNED`, and no booking request is stored

### Requirement: Supervisor checks booking
A loan operations supervisor SHALL be able to `CONFIRM` or `REJECT` a pending booking. Confirm SHALL open the loan account with its schedule, disburse the net amount and move the case to `DISBURSED`. Reject SHALL require a note and move the case back to `SIGNED`; the existing offer acceptance and signature certificate SHALL remain valid.

#### Scenario: F1 confirm
- **GIVEN** Marco prepared Maria's booking
- **WHEN** Ella Reyes confirms with a new `Idempotency-Key`
- **THEN** status is `DISBURSED`, there is one loan account with 24 installments, and one disbursement of 14700000 centavos (principal minus the 2% fee)

#### Scenario: Reject
- **WHEN** Ella rejects a pending booking with note "Wrong first due date"
- **THEN** status is `SIGNED`, the signature certificate is unchanged, and Marco can prepare again without the borrower signing again

#### Scenario: Reject needs a note
- **WHEN** Ella rejects without a note
- **THEN** the response is 422 problem-details

#### Scenario: Only supervisors check
- **WHEN** Paolo, Rina or Marco calls check
- **THEN** each gets 403 problem-details

### Requirement: Maker-checker on booking
The person who prepared a booking SHALL NOT confirm or reject it, whatever their role. The refusal SHALL be 403 problem-details with type `/problems/maker-checker`, and nothing SHALL change.

#### Scenario: Preparer cannot check
- **GIVEN** a pending booking request prepared by Ella (inserted by the test)
- **WHEN** Ella confirms it
- **THEN** the response is 403 with type `/problems/maker-checker`, the status is still `PENDING_CHECKER`, and no loan account exists

### Requirement: Exact schedule
The repayment schedule SHALL be in integer centavos, the sum of installments SHALL equal principal plus interest, and the rounding remainder SHALL be on the last installment.

#### Scenario: F2 schedule totals
- **WHEN** Joel's ₱120,000.00 / 36 grade C booking is confirmed
- **THEN** the schedule has 36 installments, every amount is an integer, the sum equals the loan account's total repayable, and only the last installment may differ from the others

### Requirement: Idempotent booking requests
Prepare and check SHALL require an `Idempotency-Key` header. Repeating a request with the same key SHALL return the original response and create nothing. Reusing a key with a different body SHALL be refused. A key whose first request is still running SHALL get 409, and a key whose first request failed SHALL replay that failure; a retry uses a new key. There SHALL be at most one loan account per application and one disbursement per loan account.

#### Scenario: Missing key
- **WHEN** Marco prepares booking without an `Idempotency-Key`
- **THEN** the response is 400 problem-details

#### Scenario: Repeat confirm
- **WHEN** Ella sends the same confirm request with the same key twice
- **THEN** both responses are identical, and there is one loan account and one disbursement

#### Scenario: Concurrent confirms
- **WHEN** two confirm requests with different keys arrive together for the same booking
- **THEN** one returns 200, the other 409 with type `/problems/booking-in-progress`, and there is one loan account and one disbursement

#### Scenario: Same key while in progress
- **GIVEN** a confirm is still running (disbursement in `TIMEOUT` mode)
- **WHEN** the same confirm with the same key is sent again
- **THEN** the response is 409 problem-details with type `/problems/idempotency-in-progress`

#### Scenario: Same key after a failure replays it
- **GIVEN** a confirm with key K failed with 503
- **WHEN** the same request with key K is sent again
- **THEN** the same 503 response is returned and no service is called

#### Scenario: Key reused with a different body
- **WHEN** Ella reuses a confirm key with action `REJECT`
- **THEN** the response is 422 problem-details with type `/problems/idempotency-key-reused`

### Requirement: Safe retry after a failed booking
If core banking or disbursement is unavailable, confirm SHALL return 503 problem-details, the case SHALL stay `PENDING_CHECKER` with the last error, and a history row SHALL record the failure. A retry SHALL complete the booking without creating a second account or disbursement. While a confirm is in flight or after it failed, reject and prepare SHALL be refused with 409.

#### Scenario: Core banking outage, then retry
- **GIVEN** core banking is in `OUTAGE` mode
- **WHEN** Ella confirms Maria's booking
- **THEN** the response is 503, the status is `PENDING_CHECKER`, the case shows the last error, and history has "Booking failed: core banking unavailable"
- **WHEN** the switch is set to `NORMAL` and Ella immediately confirms again with a new key (no wait)
- **THEN** status is `DISBURSED` with one loan account and one disbursement

#### Scenario: Disbursement fails after the account is opened
- **GIVEN** disbursement is in `TIMEOUT` mode
- **WHEN** Ella confirms
- **THEN** the response is 503 within the timeout plus 500 ms, the loan account exists, no disbursement exists, and the status is `PENDING_CHECKER`
- **WHEN** the switch is set to `NORMAL` and Ella immediately confirms again with a new key (no wait)
- **THEN** status is `DISBURSED` with the same loan account number and one disbursement

#### Scenario: Reject during or after a failed confirm
- **GIVEN** Ella's confirm failed at disbursement, so the loan account exists
- **WHEN** Ella rejects the booking, or Marco prepares again
- **THEN** each gets 409 problem-details, the loan account is unchanged, and no second account or disbursement is created

### Requirement: Booking in history
Each booking status change SHALL write one history row with the actor and from→to; a failed attempt SHALL write a row without a status change.

#### Scenario: F1 history
- **WHEN** Marco prepares and Ella confirms Maria's booking
- **THEN** history ends with "Booking prepared" (Marco Bautista, `SIGNED`→`PENDING_CHECKER`) and "Loan booked and disbursed" (Ella Reyes, `PENDING_CHECKER`→`DISBURSED`)

### Requirement: Booking panel in the case view
The case page SHALL use the booking screen's booking actions: prepare for loan ops on a `SIGNED` case (disabled while the checklist is incomplete), confirm, reject and retry for the supervisor on `PENDING_CHECKER`, and the loan account, schedule and disbursement once booked. Each user action SHALL send a new idempotency key, reused only when that same action is resubmitted; Retry SHALL always send a new key.

#### Scenario: Booked case page
- **WHEN** staff open Maria's disbursed case
- **THEN** the page shows the loan account number, the 24-row schedule with peso amounts and the disbursement reference

#### Scenario: Same actions on case page and booking screen
- **WHEN** Marco opens Maria's signed case and the booking screen with her case selected
- **THEN** both show the same "Prepare booking" action with the same enabled state

### Requirement: Screening before disbursement
Every booking confirm SHALL screen the applicant before opening the loan account or paying out, and store the result. If screening is unavailable the confirm SHALL fail with 503 like any other service failure (booking exception, safe retry with a new idempotency key). If the result is a match the confirm SHALL fail with 422 `SANCTIONS_MATCH`, write a history row, and open no account and move no money. A manual clearance SHALL NOT be possible at this stage.

#### Scenario: Outage before disbursement
- **GIVEN** Ella checks a booking and AML screening is in `OUTAGE`
- **WHEN** she confirms
- **THEN** the response is 503 "Booking failed: AML screening unavailable", no loan account exists, and the case appears in booking exceptions

#### Scenario: Retry after restore
- **GIVEN** the confirm above failed and screening is restored
- **WHEN** Ella retries with a new idempotency key
- **THEN** the loan is booked and disbursed exactly once

#### Scenario: Match before disbursement
- **GIVEN** the applicant now returns a sanctions match
- **WHEN** Ella confirms
- **THEN** the response is 422 `SANCTIONS_MATCH`, no account is opened, no disbursement exists, and the history says "Booking stopped: sanctions match before disbursement"

## MODIFIED Requirements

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

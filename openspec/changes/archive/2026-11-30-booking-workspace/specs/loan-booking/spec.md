## MODIFIED Requirements

### Requirement: Loan ops prepares booking
A loan operations user SHALL be able to prepare booking for an `APPROVED` case whose booking checklist is complete (approved terms, decision record, every required document attached). The booking request SHALL freeze the approved terms, pricing and first due date, and the case SHALL move to `PENDING_CHECKER`. Preparing with an incomplete checklist SHALL be refused with 422 naming each failed item, and nothing SHALL change.

#### Scenario: F1 prepare
- **GIVEN** Maria Santos's case is auto-approved (₱150,000.00 / 24, grade A) with her Government ID and payslip attached
- **WHEN** Marco Bautista prepares booking with a new `Idempotency-Key`
- **THEN** the response is 200 with status `PENDING_CHECKER` and a booking request with amount 15000000, tenor 24, grade `A`, monthly rate 120 bps and integer centavo totals

#### Scenario: F2 prepare uses the counter-offer
- **GIVEN** Joel Reyes's case was approved at the counter-offer ₱120,000.00 / 36, grade C
- **WHEN** Marco prepares booking
- **THEN** the booking request has amount 12000000, tenor 36, grade `C`

#### Scenario: Prepare on wrong status
- **WHEN** Marco prepares booking on a `REFERRED` case
- **THEN** the response is 409 problem-details

#### Scenario: Only loan ops prepares
- **WHEN** Paolo Tan, Rina Aquino or Ella Reyes calls prepare
- **THEN** each gets 403 problem-details

#### Scenario: Checklist incomplete
- **GIVEN** an approved PL case with no payslip attached
- **WHEN** Marco prepares booking
- **THEN** the response is 422 naming "Required documents attached" and "Payslip (latest month)", the status stays `APPROVED`, and no booking request is stored

### Requirement: Booking panel in the case view
The case page SHALL use the booking screen's booking actions: prepare for loan ops on an `APPROVED` case (disabled while the checklist is incomplete), confirm, reject and retry for the supervisor on `PENDING_CHECKER`, and the loan account, schedule and disbursement once booked. Each user action SHALL send a new idempotency key, reused only when that same action is resubmitted; Retry SHALL always send a new key.

#### Scenario: Booked case page
- **WHEN** staff open Maria's disbursed case
- **THEN** the page shows the loan account number, the 24-row schedule with peso amounts and the disbursement reference

#### Scenario: Same actions on case page and booking screen
- **WHEN** Marco opens Maria's approved case and the booking screen with her case selected
- **THEN** both show the same "Prepare booking" action with the same enabled state

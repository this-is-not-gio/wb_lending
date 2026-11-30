# loan-restructuring Specification

## Purpose

Let a delinquent loan be restructured. A borrower or collector request is proposed by collections and approved by a different person within that person's authority. The new schedule is then booked in core banking exactly once (LND-CLX-005, SS-007, WF-005).

## Requirements

### Requirement: Borrower restructure request (simulated)
`POST /simulators/borrower/restructure-requests` `{ loanAccountId, reason }` SHALL create a restructure request with source `BORROWER` and status `REQUESTED`, and write an activity-history row (null → `REQUESTED`). Any signed-in staff member may call it. The response is 201.

#### Scenario: Borrower request arrives
- **GIVEN** Edwin Salazar's loan has no active request
- **WHEN** the borrower simulator submits a request for it
- **THEN** the response is 201 with status `REQUESTED` and source `BORROWER`

### Requirement: Collector proposes terms
A `COLLECTIONS` user SHALL be able to propose `{ tenorMonths, holiday }` in two ways:
- on a `REQUESTED` request, with `POST /collections/restructures/:id/propose`
- as a new collector request, with `POST /collections/accounts/:id/restructures` `{ reason, tenorMonths, holiday }`

Either way the request becomes `PROPOSED`, records the proposer, and stores a preview: the outstanding principal and the new installments. An activity-history row is written.

#### Scenario: Teresa's request proposed
- **GIVEN** the seeded REQUESTED request on Teresa Villanueva's loan
- **WHEN** Jun Ramos proposes 12 months with no holiday
- **THEN** the request is `PROPOSED` with Jun Ramos as proposer, and its preview has 12 installments whose total equals the loan's outstanding principal

### Requirement: Proposal input and access
A proposal SHALL be refused as follows:
- `tenorMonths` is not an integer from 1 to 36, or `holiday` is not a boolean → 400.
- The request is not `REQUESTED` → 409 `/problems/invalid-transition`.
- The caller is not in the `COLLECTIONS` role → 403.

#### Scenario: Proposing twice refused
- **GIVEN** a PROPOSED request
- **WHEN** Jun Ramos proposes on it again
- **THEN** the response is 409 with `/problems/invalid-transition`

#### Scenario: Invalid tenor refused
- **WHEN** Jun Ramos proposes a tenor of 0, 37 or 6.5
- **THEN** each response is 400 and the request is unchanged

#### Scenario: Other roles cannot propose
- **WHEN** an approver or a loan officer proposes terms
- **THEN** the response is 403

### Requirement: One active request per delinquent loan
A request SHALL be created only on a loan with DPD > 0. Otherwise the response is 422 `/problems/not-delinquent`. While a loan has a request in `REQUESTED`, `PROPOSED` or `APPROVED`, a new request on it SHALL be refused with 422 `/problems/restructure-open`.

#### Scenario: Second active request refused
- **GIVEN** Teresa's loan has a REQUESTED request
- **WHEN** Jun Ramos creates a collector request on the same loan
- **THEN** the response is 422 with `/problems/restructure-open`

#### Scenario: Current loan refused
- **WHEN** a request is created on a loan with nothing overdue
- **THEN** the response is 422 with `/problems/not-delinquent`

### Requirement: New schedule rules
The new schedule SHALL be built as follows:
- It spreads the loan's outstanding principal over `tenorMonths` equal monthly installments in integer centavos, with the remainder on the last installment.
- It adds no interest or fees.
- Its first due date is the business date + 1 month, or + 2 months when `holiday` is true.
- Its installment total SHALL equal the outstanding principal exactly.

#### Scenario: Remainder on last installment
- **GIVEN** an outstanding principal of ₱10,000.01
- **WHEN** a 3-month schedule is built
- **THEN** the installments are ₱3,333.33, ₱3,333.33 and ₱3,333.35, totalling ₱10,000.01

#### Scenario: Holiday shifts the first due date
- **GIVEN** the business date 2026-11-30
- **WHEN** a schedule is built with and without the holiday
- **THEN** the first due date is 2027-01-30 with the holiday and 2026-12-30 without it

### Requirement: Approval by someone else within authority
`POST /collections/restructures/:id/approve` SHALL be refused, leaving the request unchanged, as follows:
- by the proposer, whatever their role: 403 `/problems/same-maker-checker`, checked first
- by any other non-approver: 403
- not `PROPOSED`: 409 `/problems/invalid-transition`
- outstanding principal and grade beyond the approver's authority: 403 `/problems/authority-breach`, with the committee hint

#### Scenario: Proposer cannot approve
- **GIVEN** Teresa's request PROPOSED by Jun Ramos
- **WHEN** Jun Ramos approves it
- **THEN** the response is 403 with `/problems/same-maker-checker`, and the request stays `PROPOSED`

#### Scenario: Other non-approvers refused
- **WHEN** a loan officer approves a PROPOSED request
- **THEN** the response is 403

#### Scenario: Above authority blocked
- **GIVEN** a PROPOSED request whose outstanding principal is above the approver's limit
- **WHEN** the approver approves it
- **THEN** the response is 403 with `/problems/authority-breach` and reason `ABOVE_AUTHORITY`, and the request stays `PROPOSED`

#### Scenario: Approving twice refused
- **GIVEN** a BOOKED request
- **WHEN** Rina Aquino approves it with a new key
- **THEN** the response is 409 with `/problems/invalid-transition`

### Requirement: Approval needs an idempotency key
An approval without an `Idempotency-Key` header SHALL be refused with 400, and the request is left unchanged.

#### Scenario: Missing idempotency key
- **WHEN** Rina Aquino approves without an `Idempotency-Key`
- **THEN** the response is 400 and the request stays `PROPOSED`

### Requirement: Booking the restructure
On an allowed approval, the system SHALL record the request as `APPROVED` with the approver, and then book it in core banking. On success:
- the loan's unpaid installments are marked superseded
- the new installments are added
- the request becomes `BOOKED`
- an activity-history row is written for each transition

After booking, the loan's DPD, overdue amount and bucket are computed only from non-superseded installments. The loan therefore has DPD 0 and leaves the collector queue.

#### Scenario: Teresa restructured
- **GIVEN** Teresa's request PROPOSED by Jun Ramos for 12 months
- **WHEN** Rina Aquino approves it with a new key
- **THEN** the response is 200 with status `BOOKED`, Teresa's loan shows DPD 0 with 12 new installments totalling the former outstanding principal, and she is no longer in the collector queue

#### Scenario: Repeat key returns the original
- **GIVEN** Rina Aquino approved Teresa's request with key K
- **WHEN** the same approval is sent again with key K
- **THEN** the response equals the original, and core banking recorded one restructure

### Requirement: Core outage during booking
If core banking is unavailable (outage or timeout) during booking, the request SHALL remain `APPROVED`, no installment is changed, and the response is 503 with a retryable problem-details body. `POST /collections/restructures/:id/book` (role `APPROVER`, `Idempotency-Key` required) SHALL retry the booking of an `APPROVED` request. On any other status it gives 409 `/problems/invalid-transition`.

#### Scenario: Outage then retry
- **GIVEN** core banking is in `OUTAGE` mode
- **WHEN** Rina Aquino approves Teresa's PROPOSED request
- **THEN** the response is 503, the request is `APPROVED`, and the schedule is unchanged
- **WHEN** core is set back to `NORMAL` and Rina retries the booking with a new key
- **THEN** the request is `BOOKED` with exactly one new schedule

### Requirement: Reject a request
`POST /collections/restructures/:id/reject` `{ reason }` SHALL let the `APPROVER` role move a `REQUESTED` or `PROPOSED` request to `REJECTED`, with an activity-history row. The reason must be a non-empty string; otherwise the response is 400. Any other status gives 409 `/problems/invalid-transition`. A rejected request no longer blocks a new request on the loan.

#### Scenario: Rejected then re-requested
- **GIVEN** a PROPOSED request on Teresa's loan
- **WHEN** Rina Aquino rejects it with reason "Income not verified"
- **THEN** it is `REJECTED`, and Jun Ramos can create a new collector request on the loan

### Requirement: Restructure reads
`GET /collections/restructures?status=` and `GET /collections/restructures/:id` SHALL return requests with:
- borrower and account
- source, reason and status
- tenor and holiday
- outstanding principal and preview installments
- proposer and approver names
- the time of each transition

Both are available to the `COLLECTIONS` and `APPROVER` roles; other roles get 403. The C2 loan collection view SHALL include the loan's latest request, or null.

#### Scenario: Approver sees proposed requests
- **GIVEN** Teresa's request is PROPOSED
- **WHEN** Rina Aquino lists requests with `status=PROPOSED`
- **THEN** Teresa's request is listed with its preview and Jun Ramos as proposer

#### Scenario: Loan officer refused
- **WHEN** a loan officer lists restructure requests
- **THEN** the response is 403

### Requirement: Restructuring screens
The backoffice SHALL provide:
- a Restructuring list for the collections role
- on the loan collection page, a Propose form (tenor, holiday) that shows the schedule preview
- for the approver role, a Restructuring approvals tab listing PROPOSED and APPROVED requests with Approve, Reject and (for APPROVED) Retry booking actions

API refusals are shown inline. Hiding actions is cosmetic only; the backend enforces every rule.

#### Scenario: Approver tab
- **WHEN** Rina Aquino signs in
- **THEN** the sidebar has a Restructuring entry, and the tab lists Teresa's PROPOSED request with Approve and Reject

#### Scenario: Refusal shown inline
- **GIVEN** the approve call returns `/problems/authority-breach`
- **WHEN** the tab renders the result
- **THEN** the problem detail and the credit-committee hint are shown on that row

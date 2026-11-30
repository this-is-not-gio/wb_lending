# promise-to-pay Specification

## Purpose

Let collections staff record a borrower's promise to pay on a delinquent loan. The backend enforces the amount and date rules and allows only one open promise per loan. The system derives whether each promise is kept or broken, and escalates broken ones in the collector queue (LND-CLX-004).

## Requirements

### Requirement: Record a promise to pay
`POST /collections/accounts/:id/promises` SHALL accept `{ amountCentavos, payBy }`. It SHALL store one append-only promise with:
- the amount
- the pay-by date
- the business clock's time
- the signed-in recorder
- the loan's overdue amount at that moment

It SHALL also write one activity-history row: actor, action `PROMISE_RECORDED`, from null to `OPEN`. The response is 201 with the promise and its status. Promises cannot be changed or deleted.

#### Scenario: Promise recorded
- **GIVEN** the clock is 10:00 Manila on the seed date, and Teresa Villanueva's loan has no promise
- **WHEN** Jun Ramos records a promise of her full overdue amount, payable 7 days later
- **THEN** the response is 201 with status `OPEN`, the loan view lists the promise first with Jun Ramos as recorder, and one `PROMISE_RECORDED` activity-history row exists

#### Scenario: Promises are append-only
- **WHEN** a stored promise row is updated or deleted directly in the database
- **THEN** the database refuses the change

### Requirement: Promise input and access
The system SHALL refuse a promise body that has missing fields, a non-integer or non-numeric `amountCentavos`, or a `payBy` that is not a real `YYYY-MM-DD` date. The refusal is 400 with a problem-details body. Only the `COLLECTIONS` role may record a promise; every other role gets 403. A refused promise is not stored.

#### Scenario: Malformed body refused
- **WHEN** Jun Ramos sends an amount of `"abc"`, an amount of `100.5`, or a `payBy` of `"next week"`
- **THEN** each response is 400 with a problem-details body, and nothing is stored

#### Scenario: Other roles refused
- **WHEN** a loan officer or an approver records a promise
- **THEN** the response is 403 and nothing is stored

### Requirement: Promise amount
The system SHALL refuse a promise whose amount is 0 or less, or greater than the loan's overdue amount as of the business date. The refusal is 422 with problem type `/problems/promise-amount`.

#### Scenario: Zero refused
- **WHEN** Jun Ramos records a promise of 0 on Teresa's loan
- **THEN** the response is 422 with `/problems/promise-amount`

#### Scenario: Above overdue refused
- **WHEN** Jun Ramos records a promise of Teresa's overdue amount plus 1 centavo
- **THEN** the response is 422 with `/problems/promise-amount`

#### Scenario: Exactly overdue accepted
- **WHEN** Jun Ramos records a promise of exactly Teresa's overdue amount
- **THEN** the response is 201

### Requirement: Promise date
The system SHALL refuse a promise whose `payBy` is before the business date or more than 14 days after it. The refusal is 422 with problem type `/problems/promise-date`. The business date itself and business date + 14 are both accepted.

#### Scenario: Date edges
- **WHEN** Jun Ramos records promises (each on a loan with no open promise) with `payBy` at business date − 1, business date, business date + 14 and business date + 15
- **THEN** − 1 and + 15 are refused with `/problems/promise-date`, and the business date and + 14 are accepted

### Requirement: One open promise per loan
The system SHALL refuse a new promise on a loan whose latest promise is `OPEN`. The refusal is 422 with problem type `/problems/promise-open`. When the latest promise is `KEPT` or `BROKEN`, a new promise may be recorded.

#### Scenario: Second open promise refused
- **GIVEN** Teresa's loan has an OPEN promise
- **WHEN** Jun Ramos records another promise on it
- **THEN** the response is 422 with `/problems/promise-open`, and the loan still has one promise

#### Scenario: New promise after a broken one
- **GIVEN** Lorna Medina's loan has a BROKEN promise
- **WHEN** Jun Ramos records a valid promise on it
- **THEN** the response is 201 with status `OPEN`

### Requirement: Only delinquent loans take promises
The system SHALL refuse a promise on a loan with DPD 0 with 422 and problem type `/problems/not-delinquent`. A promise on an unknown loan gives 404.

#### Scenario: Current loan refused
- **GIVEN** a booked loan with nothing due
- **WHEN** Jun Ramos records a promise on it
- **THEN** the response is 422 with `/problems/not-delinquent`

#### Scenario: Unknown loan
- **WHEN** Jun Ramos records a promise on a loan id that does not exist
- **THEN** the response is 404 with a problem-details body, and nothing is stored

### Requirement: A promise is not a contact
Recording a promise SHALL NOT be checked against contact hours. It SHALL NOT count toward the daily contact limit or add a collection contact.

#### Scenario: Promise outside contact hours
- **GIVEN** the clock is 21:15 Manila
- **WHEN** Jun Ramos records a valid promise on Teresa's loan
- **THEN** the response is 201

#### Scenario: Promise does not use up the contact limit
- **GIVEN** Teresa's loan has 2 contacts today
- **WHEN** Jun Ramos records a promise and then logs a contact during contact hours
- **THEN** both are accepted, and the loan view reports 3 contacts today

### Requirement: Derived promise status
The system SHALL derive each promise's status as of the business date:
- `KEPT`: the loan's overdue amount has come down by at least the promised amount compared with the overdue amount when the promise was recorded.
- `BROKEN`: not kept, and `payBy` is before the business date.
- `OPEN`: otherwise.

#### Scenario: Open until the date passes
- **GIVEN** an unpaid promise with `payBy` D
- **WHEN** the business date is D
- **THEN** the status is `OPEN`

#### Scenario: Broken after the date
- **GIVEN** an unpaid promise with `payBy` D
- **WHEN** the business date is D + 1
- **THEN** the status is `BROKEN`

#### Scenario: Kept when paid
- **GIVEN** an OPEN promise of amount A
- **WHEN** the installment payments on the loan reduce its overdue amount by at least A
- **THEN** the status is `KEPT`, including after `payBy` has passed

### Requirement: Escalation in the collector queue
Each `GET /collections/queue` row SHALL include:
- `promise`: the latest promise (amount, pay-by date, status), or null
- `escalated`: true when the latest promise is `BROKEN`

`GET /collections/accounts/:id` SHALL include all of the loan's promises, newest first.

#### Scenario: Seeded broken promise escalated
- **GIVEN** the seeded data on the seed date
- **WHEN** Jun Ramos opens the collector queue
- **THEN** Lorna Medina's row has a promise with status `BROKEN` and `escalated` true, and Teresa Villanueva's row has `promise` null and `escalated` false

### Requirement: Promise screen
The backoffice loan collection page SHALL show a "Promise to pay" panel with the loan's promises and their statuses. It SHALL show a "Record promise" form (amount in pesos, pay-by date) unless the latest promise is OPEN. Hiding the form is cosmetic; the backend enforces the rule. A refusal returned by the API is shown as an inline error. The collector queue SHALL show an "Escalated" badge on rows where `escalated` is true.

#### Scenario: Escalated badge
- **WHEN** the collector queue renders Lorna Medina's row with `escalated` true
- **THEN** the row shows an "Escalated" badge

#### Scenario: Form hidden while open
- **GIVEN** the loan view's latest promise is OPEN
- **WHEN** the page renders
- **THEN** the panel shows the promise as Open, and no Record promise form is shown

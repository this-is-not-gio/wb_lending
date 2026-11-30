# collections-queue Specification

## Purpose

Show collections staff which booked loans are past due, how late each one is, how much is overdue, and what to do next. All of this is calculated as of a business date that the demo can control.

## Requirements

### Requirement: Days past due
The system SHALL compute a loan's days past due (DPD) as the number of calendar days from the due date of its oldest not-fully-paid installment to the business date (Asia/Manila). An installment is fully paid when the amount paid equals its total. A loan with no unpaid installment due before the business date has DPD 0.

#### Scenario: Nothing due yet
- **GIVEN** a loan whose first installment is due after the business date
- **WHEN** DPD is computed
- **THEN** DPD is 0

#### Scenario: Oldest unpaid installment drives DPD
- **GIVEN** a loan with installment 1 due 34 days before the business date and installment 2 due 4 days before, both unpaid
- **WHEN** DPD is computed
- **THEN** DPD is 34

#### Scenario: Partly paid installment is still unpaid
- **GIVEN** installment 1, due 10 days before the business date, has a total of 500000 centavos and 499999 centavos paid
- **WHEN** DPD is computed
- **THEN** DPD is 10

#### Scenario: Paid installments are skipped
- **GIVEN** installment 1 is fully paid and installment 2 is due 5 days before the business date and unpaid
- **WHEN** DPD is computed
- **THEN** DPD is 5

#### Scenario: Due today is not late
- **GIVEN** an unpaid installment due on the business date
- **WHEN** DPD is computed
- **THEN** DPD is 0

### Requirement: Delinquency buckets
The system SHALL place each loan with DPD above 0 in exactly one bucket: `1-30`, `31-60`, `61-90` or `90+`. A loan with DPD 0 has no bucket.

#### Scenario: Bucket edges
- **WHEN** DPD is 1, 30, 31, 60, 61, 90 or 91
- **THEN** the bucket is `1-30`, `1-30`, `31-60`, `31-60`, `61-90`, `61-90` or `90+` respectively

### Requirement: Overdue and outstanding amounts
The system SHALL report two amounts in integer centavos:
- The overdue amount: the unpaid part of every installment due before the business date.
- The outstanding principal: the principal of every installment that is not fully paid.

#### Scenario: Overdue counts only installments already due
- **GIVEN** installments of 500000 centavos due 34 days ago, 4 days ago and in 26 days, nothing paid
- **WHEN** the queue row is built
- **THEN** the overdue amount is 1000000 centavos

#### Scenario: Partial payment reduces overdue
- **GIVEN** one installment of 500000 centavos due 10 days ago with 100000 centavos paid
- **WHEN** the queue row is built
- **THEN** the overdue amount is 400000 centavos

#### Scenario: Outstanding principal leaves out fully paid installments
- **GIVEN** three installments with principal 400000 centavos each, the first fully paid and the second partly paid
- **WHEN** the queue row is built
- **THEN** the outstanding principal is 800000 centavos

### Requirement: Collection strategy by bucket
The system SHALL show a next action for each delinquent loan, taken from a fixed, read-only strategy table:

| Bucket | Next action |
|---|---|
| `1-30` | "Call borrower" |
| `31-60` | "Call and request promise to pay" |
| `61-90` | "Escalate: offer restructuring" |
| `90+` | "Review for write-off" |

#### Scenario: Next action follows the bucket
- **GIVEN** a loan at 34 DPD
- **WHEN** the queue is listed
- **THEN** its next action is "Call and request promise to pay"

### Requirement: Business clock
The system SHALL use a business date-time for every collections calculation. By default this is the current time.
- `PUT /simulators/clock` with an ISO 8601 date-time sets an override.
- `PUT /simulators/clock` with `null` clears the override.
- `GET /simulators/clock` returns the business date-time, the Manila business date, and whether an override is set.

Any signed-in staff member may read or set the clock. An invalid value is rejected with 400 and leaves the clock unchanged.

#### Scenario: Override moves DPD
- **GIVEN** a loan at 34 DPD
- **WHEN** the clock is set 10 days later
- **THEN** the queue shows the loan at 44 DPD

#### Scenario: Reset returns to real time
- **GIVEN** a clock override is set
- **WHEN** `PUT /simulators/clock` is called with `null`
- **THEN** `GET /simulators/clock` reports that no override is set

#### Scenario: Invalid value refused
- **WHEN** `PUT /simulators/clock` is called with "not-a-date"
- **THEN** the response is 400 with an RFC 9457 problem-details body, and the clock is unchanged

#### Scenario: Unauthenticated refused
- **WHEN** a clock endpoint is called without a token
- **THEN** the response is 401

### Requirement: Collector queue
`GET /collections/queue` SHALL return every booked loan with DPD above 0. Rows are sorted by DPD descending, then by account number.

Each row has:
- loan account id
- account number
- borrower name
- DPD
- bucket
- overdue amount (centavos)
- outstanding principal (centavos)
- next action
- latest collection activity (time, channel, summary, and whether it was automated), or null

Loans with DPD 0 are left out. Only the `COLLECTIONS` role may call this endpoint; every other role gets 403 while the module is on; while `COLLECTIONS` is disabled every role gets 404 `/problems/module-disabled`.

#### Scenario: Current loans excluded
- **GIVEN** the seeded delinquent loans and a booked loan with nothing due
- **WHEN** Jun Ramos lists the queue
- **THEN** the delinquent loans appear and the current loan does not

#### Scenario: Sorted most late first
- **WHEN** Jun Ramos lists the seeded queue on the seed date
- **THEN** the rows are, in order: Arnel Pascual (128), Lorna Medina (63), Teresa Villanueva (34), Edwin Salazar (12)

#### Scenario: Automated reminder shown as latest activity
- **GIVEN** Teresa Villanueva has a seeded automated SMS reminder
- **WHEN** the queue is listed
- **THEN** her row's latest activity is that SMS reminder, marked automated

#### Scenario: Other roles refused
- **WHEN** a loan officer, approver, loan ops or loan ops supervisor calls `GET /collections/queue`
- **THEN** the response is 403

### Requirement: Delinquency summary
`GET /collections/summary` SHALL return the number of loans and total overdue centavos for each bucket, in the order `1-30`, `31-60`, `61-90`, `90+`, plus totals across all buckets. It uses the same rules as the queue. A bucket with no loans is still included, with zeros. Only the `COLLECTIONS` role may call it (403 for every other role while the module is on; while `COLLECTIONS` is disabled every role gets 404 `/problems/module-disabled`).

#### Scenario: Seeded summary
- **WHEN** Jun Ramos requests the summary with the seeded data on the seed date
- **THEN** each of the four buckets has 1 loan and the total count is 4

#### Scenario: Empty bucket returned with zeros
- **GIVEN** the clock is set 30 days after the seed date, so no seeded loan is in `1-30`
- **WHEN** Jun Ramos requests the summary
- **THEN** bucket `1-30` is present with count 0 and overdue 0

#### Scenario: Other roles refused
- **WHEN** an approver calls `GET /collections/summary`
- **THEN** the response is 403

### Requirement: Delinquency overview screen
The backoffice SHALL show the collections role a Collections page with two parts:
- One KPI card per bucket, showing the loan count and the overdue amount in pesos.
- The collector queue table, with the columns Borrower | Account | DPD | Bucket | Overdue | Next action | Last activity.

Amounts are formatted as pesos from centavos.

#### Scenario: Page shows the queue
- **GIVEN** Jun Ramos is signed in
- **WHEN** he opens Collections
- **THEN** he sees four bucket cards and a row for Teresa Villanueva at 34 DPD in bucket 31-60

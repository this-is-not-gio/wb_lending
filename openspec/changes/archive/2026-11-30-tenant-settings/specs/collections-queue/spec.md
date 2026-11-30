## MODIFIED Requirements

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

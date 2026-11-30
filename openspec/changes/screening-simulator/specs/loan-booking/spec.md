## ADDED Requirements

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

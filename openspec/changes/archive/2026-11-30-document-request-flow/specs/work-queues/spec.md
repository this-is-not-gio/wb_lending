## MODIFIED Requirements

### Requirement: Stage SLA policy
Each open application status SHALL have an SLA target in hours and an owner queue: `SUBMITTED` 1h Loan officers, `REFERRED` 8h Loan officers, `PENDING_APPROVAL` 4h Approvers, `APPROVED` 24h Loan operations, `PENDING_CHECKER` 4h Ops supervisor. `INFO_REQUESTED` is waiting on the borrower: it SHALL have no SLA target, but its owner queue is Loan officers. Closed statuses (`DECLINED`, `DISBURSED`, `WITHDRAWN`) SHALL have no SLA and no owner. The SLA clock SHALL start when the application entered its current status, as recorded in activity history, so a case returned from `INFO_REQUESTED` to `REFERRED` restarts the `REFERRED` clock.

#### Scenario: On track
- **GIVEN** a `REFERRED` case that entered that status 3 hours ago
- **WHEN** its SLA is computed
- **THEN** it is due 5 hours from now with state `ON_TRACK`

#### Scenario: Due soon boundary
- **GIVEN** a `PENDING_APPROVAL` case with exactly 120 minutes left
- **WHEN** its SLA is computed
- **THEN** the state is `DUE_SOON`, and with 121 minutes left it is `ON_TRACK`

#### Scenario: Breached
- **GIVEN** a `REFERRED` case that entered that status 9 hours ago
- **WHEN** its SLA is computed
- **THEN** the state is `BREACHED` with 60 minutes overdue

#### Scenario: Way past
- **GIVEN** a `REFERRED` case that entered that status more than 16 hours ago (overdue by more than its 8h target)
- **WHEN** its SLA is computed
- **THEN** the state is `WAY_PAST`; at exactly 16 hours it is still `BREACHED`

#### Scenario: Closed case has no SLA
- **WHEN** the SLA of a `DECLINED` or `DISBURSED` case is computed
- **THEN** there is no due time, no state and no owner

#### Scenario: Clock restarts on a new status
- **GIVEN** a case that was `REFERRED` for 10 hours and then moved to `PENDING_APPROVAL` 1 hour ago
- **WHEN** its SLA is computed
- **THEN** it is measured against the 4h approval target from the moment it entered `PENDING_APPROVAL` (3 hours left, `ON_TRACK`)

#### Scenario: Info requested has no SLA
- **GIVEN** a case that has been `INFO_REQUESTED` for 3 days
- **THEN** it shows no SLA state and no overdue marker

#### Scenario: Clock restarts when the borrower complies
- **GIVEN** a case that returned from `INFO_REQUESTED` to `REFERRED` 1 hour ago
- **THEN** its `REFERRED` SLA shows 1 hour elapsed of 8

#### Scenario: Withdrawn is closed
- **GIVEN** a `WITHDRAWN` case
- **THEN** it has no SLA and no owner and appears in no My queue

## ADDED Requirements

### Requirement: Loan officer queue includes info-requested cases
My queue for a loan officer SHALL list `SUBMITTED`, `REFERRED` and `INFO_REQUESTED` cases.

#### Scenario: Officer sees waiting cases
- **WHEN** a loan officer opens My queue with one `INFO_REQUESTED` case
- **THEN** the case is listed with status "Info requested"

## MODIFIED Requirements

### Requirement: Stage SLA policy
Each open application status SHALL have an SLA target in hours and an owner queue: `SUBMITTED` 1h Loan officers, `REFERRED` 8h Loan officers, `PENDING_APPROVAL` 4h Approvers, `PENDING_COMMITTEE` 48h Credit committee, `APPROVED` 24h Approvers (the offer is waiting to be sent), `SIGNED` 24h Loan operations, `PENDING_CHECKER` 4h Ops supervisor. `INFO_REQUESTED` is waiting on the borrower: it SHALL have no SLA target, but its owner queue is Loan officers. `OFFER_SENT` and `OFFER_ACCEPTED` are waiting on the borrower: they SHALL have no SLA target and no staff owner queue. Closed statuses (`DECLINED`, `DISBURSED`, `WITHDRAWN`, `OFFER_DECLINED`) SHALL have no SLA and no owner. The SLA clock SHALL start when the application entered its current status, as recorded in activity history, so a case returned from `INFO_REQUESTED` to `REFERRED` restarts the `REFERRED` clock.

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

#### Scenario: Committee SLA
- **GIVEN** a case that entered `PENDING_COMMITTEE` 10 hours ago
- **WHEN** its SLA is computed
- **THEN** the owner is Credit committee and it is due 38 hours from now with state `ON_TRACK`

#### Scenario: Approved case waits for the approver
- **GIVEN** a case that entered `APPROVED` 2 hours ago
- **WHEN** its SLA is computed
- **THEN** the owner is Approvers, it is due 22 hours from now with state `ON_TRACK`, and it appears in an approver's My queue

#### Scenario: Offer held with the borrower
- **GIVEN** a case that has been `OFFER_SENT` for 30 days
- **THEN** it shows no SLA state and no overdue marker, and appears in no staff My queue

# work-queues Specification

## Purpose

Stage SLA targets and owner queues for open applications, and the backoffice Work queues screen (KPI cards, role-based tabs, and the case table) that staff use to pick up and prioritise cases.

## Requirements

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

### Requirement: Work queue screen
The backoffice case list SHALL be a "Work queues" screen with four KPI cards (Breached SLA, Due within 2 hours, Way past SLA, Total applications), tabs with counts (My queue, All open, Closed, All), and a table with the columns Applicant, Product, Amount, Status, Reason, Grade, SLA, Owner. My queue SHALL be the default tab and SHALL contain the open cases whose current status the signed-in role acts on. Selecting a row SHALL open that application's case page.

#### Scenario: KPI cards
- **GIVEN** open cases with SLA states on track, due soon, breached and way past
- **WHEN** the work queue renders
- **THEN** Breached SLA counts breached plus way-past cases, Due within 2 hours counts due-soon cases, Way past SLA counts only way-past cases, and Total applications counts every application

#### Scenario: My queue per role
- **WHEN** a loan officer opens the work queue
- **THEN** My queue lists only `SUBMITTED` and `REFERRED` cases; for an approver only `PENDING_APPROVAL` and `PENDING_COMMITTEE`; for loan operations only `SIGNED`; for the ops supervisor only `PENDING_CHECKER`

#### Scenario: Tab counts
- **WHEN** the work queue renders
- **THEN** each tab shows the number of cases it contains, and selecting a tab shows those cases and puts the tab in the URL

#### Scenario: Column order and content
- **WHEN** a referred case row renders
- **THEN** the cells in order show the applicant name with initials and reference, the product with tenor, the amount, the status badge, the first decision reason, the grade tile, the SLA time ("Nh left" or "Nh over"), and the Owner cell: the name and role of the officer who created the case

#### Scenario: Row opens the case
- **WHEN** a user clicks a row, or focuses it and presses Enter
- **THEN** the case page for that application opens

#### Scenario: Empty queue
- **WHEN** the selected tab has no cases
- **THEN** a "Queue is clear" message is shown instead of the table

### Requirement: Loan officer queue includes info-requested cases
My queue for a loan officer SHALL list `SUBMITTED`, `REFERRED` and `INFO_REQUESTED` cases.

#### Scenario: Officer sees waiting cases
- **WHEN** a loan officer opens My queue with one `INFO_REQUESTED` case
- **THEN** the case is listed with status "Info requested"

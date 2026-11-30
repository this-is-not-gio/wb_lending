## MODIFIED Requirements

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

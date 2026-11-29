## ADDED Requirements

### Requirement: Queue fields in the application list
Each row of the application list SHALL also include the decision grade, the label of the first decision reason, the owner queue of the current status, the time the case entered its current status, its SLA due time, minutes left (negative when overdue), SLA state, and the name and role of the officer who created the case (`officer`). These fields SHALL be null where they do not apply (no decision yet, or a closed status). Existing fields, ordering and filters SHALL be unchanged.

#### Scenario: Referred case row
- **GIVEN** Joel Reyes's seeded referred case
- **WHEN** a signed-in user lists applications
- **THEN** his row includes grade `C`, a non-empty reason, owner "Loan officers", a stage entry time, a due time 8 hours after it, and an SLA state

#### Scenario: Closed case row
- **GIVEN** the seeded sanctions-hit case is `DECLINED`
- **WHEN** a signed-in user lists applications
- **THEN** its row has a reason but null owner, due time and SLA state

#### Scenario: Stage entry uses activity history
- **GIVEN** a case moved from `REFERRED` to `PENDING_APPROVAL`
- **WHEN** a signed-in user lists applications
- **THEN** its stage entry time equals the timestamp of the activity row for that move, and its owner is "Approvers"

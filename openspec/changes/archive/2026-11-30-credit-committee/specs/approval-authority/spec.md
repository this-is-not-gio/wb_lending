## MODIFIED Requirements

### Requirement: Approver authority limit
An approval SHALL be allowed only if the approver holds the approver role, the amount is at or below the approver's authority limit, and the grade is in the approver's allowed grades. Otherwise it SHALL be blocked with `ABOVE_AUTHORITY`, `GRADE_NOT_ALLOWED`, `NO_GRADE` (case has no grade) or `NOT_APPROVER`. All but `NOT_APPROVER` SHALL carry the hint to route to credit committee, which the approver can then do.

#### Scenario: F2 within authority
- **WHEN** Rina Aquino (limit ₱1,000,000.00, grades A–C) approves ₱120,000.00 at grade C
- **THEN** approval is allowed

#### Scenario: At the limit
- **WHEN** Rina approves exactly ₱1,000,000.00 at grade B
- **THEN** approval is allowed

#### Scenario: Above limit
- **WHEN** Rina approves ₱1,000,000.01 at grade A
- **THEN** approval is blocked with `ABOVE_AUTHORITY`

#### Scenario: F5 home loan above authority
- **WHEN** Rina approves ₱4,500,000.00 at grade B
- **THEN** approval is blocked with `ABOVE_AUTHORITY` and the credit-committee hint

#### Scenario: Grade not allowed
- **WHEN** Rina approves ₱100,000.00 at grade D
- **THEN** approval is blocked with `GRADE_NOT_ALLOWED`

#### Scenario: No grade
- **WHEN** Rina approves a case referred during a credit bureau outage (no score)
- **THEN** approval is blocked with `NO_GRADE` and the credit-committee hint

#### Scenario: Officer cannot approve
- **WHEN** Paolo Tan (loan officer) attempts an approval
- **THEN** it is blocked with `NOT_APPROVER`

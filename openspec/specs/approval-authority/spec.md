# approval-authority Specification

## Purpose

Decide whether a staff member may approve a given loan, and enforce that the preparer of an action never checks it.

## Requirements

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

### Requirement: Maker-checker
A check on an action SHALL be rejected with `SAME_MAKER_CHECKER` when the checker is the same staff member as the maker, regardless of role.

#### Scenario: Booking checked by its maker
- **WHEN** Marco Bautista prepared a booking and Marco Bautista tries to check it
- **THEN** the check is rejected with `SAME_MAKER_CHECKER`

#### Scenario: Different checker
- **WHEN** Marco prepared a booking and Ella Reyes checks it
- **THEN** the maker-checker rule passes

### Requirement: Committee threshold caps approver authority
No single approver SHALL approve an amount above ₱1,000,000.00, whatever their configured limit. Such an approval SHALL be refused with 403 problem-details `/problems/authority-breach`, reason `ABOVE_COMMITTEE_THRESHOLD` and hint "Route to credit committee.", and the case status SHALL be unchanged.

#### Scenario: Large limit still blocked
- **GIVEN** Rina Aquino's limit is raised to ₱5,000,000.00 and a ₱4,500,000.00 case is `PENDING_APPROVAL`
- **WHEN** Rina approves it
- **THEN** the response is 403 with reason `ABOVE_COMMITTEE_THRESHOLD` and the status stays `PENDING_APPROVAL`

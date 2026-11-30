# information-request Specification

## Purpose

TBD - created by archiving change document-request-flow. Update Purpose after archive.

## Requirements

### Requirement: Send an information request
A loan officer SHALL be able to send an information request on a `REFERRED` case, listing requested items (document types or free-text items) and an optional message. Items SHALL be optional by default: the request SHALL NOT mark any item as required, and a message SHALL NOT be required. The request SHALL contain at least one item or a non-empty message. Sending SHALL move the case to `INFO_REQUESTED` and record the request (items, message, sender, sent time). Other roles and other statuses SHALL be refused.

#### Scenario: Request with items and no message
- **WHEN** a loan officer sends a request on a `REFERRED` case with item "Proof of income" and no message
- **THEN** the system responds 201, the case is `INFO_REQUESTED`, and the request shows the item, no message, the officer and the sent time

#### Scenario: Request with a message only
- **WHEN** a loan officer sends a request with no items and the message "Please clarify your employer"
- **THEN** the system responds 201 and the case is `INFO_REQUESTED`

#### Scenario: Empty request
- **WHEN** a loan officer sends a request with no items and no message
- **THEN** the system responds 422 and the case stays `REFERRED`

#### Scenario: Wrong status
- **WHEN** a loan officer sends a request on a `PENDING_APPROVAL` case
- **THEN** the system responds 409 and nothing changes

#### Scenario: Not a loan officer
- **WHEN** an approver sends a request
- **THEN** the system responds 403

#### Scenario: Only one open request
- **WHEN** a loan officer sends a request on a case that is already `INFO_REQUESTED`
- **THEN** the system responds 409

### Requirement: Mark the borrower as complied
A loan officer SHALL be able to mark the open request as complied on an `INFO_REQUESTED` case, with no note required. This SHALL close the request, record who closed it and when, and return the case to `REFERRED`. The system SHALL NOT require that any requested item was received.

#### Scenario: Borrower complied
- **WHEN** a loan officer marks the request complied on an `INFO_REQUESTED` case without a note
- **THEN** the system responds 200, the request is closed as complied, and the case is `REFERRED`

#### Scenario: Nothing outstanding
- **WHEN** a loan officer marks complied on a `REFERRED` case
- **THEN** the system responds 409

#### Scenario: Not a loan officer
- **WHEN** an approver marks the request complied
- **THEN** the system responds 403

### Requirement: Withdraw the application
A loan officer SHALL be able to withdraw an application in `REFERRED` or `INFO_REQUESTED`, with an optional note. Withdrawing SHALL move the case to the terminal status `WITHDRAWN`, close any open request as withdrawn, and take the case out of every work queue. A withdrawn case SHALL accept no further actions.

#### Scenario: Withdraw while waiting on the borrower
- **WHEN** a loan officer withdraws an `INFO_REQUESTED` case without a note
- **THEN** the system responds 200, the case is `WITHDRAWN` and the open request is closed as withdrawn

#### Scenario: Withdraw a referred case
- **WHEN** a loan officer withdraws a `REFERRED` case
- **THEN** the case is `WITHDRAWN`

#### Scenario: Cannot withdraw after approval
- **WHEN** a loan officer withdraws an `APPROVED` case
- **THEN** the system responds 409 and the status is unchanged

#### Scenario: Withdrawn is final
- **WHEN** a loan officer sends a request or recommendation on a `WITHDRAWN` case
- **THEN** the system responds 409

### Requirement: Reassign the case
A loan officer SHALL be able to reassign a case in `REFERRED` or `INFO_REQUESTED` to another active loan officer. The case SHALL show its assigned officer (none until first assigned). Reassigning SHALL NOT change the status. The target SHALL be a different active loan officer, otherwise the system SHALL respond 422. Assignment is informational: any loan officer can still act on the case.

#### Scenario: Reassign
- **WHEN** a loan officer reassigns a `REFERRED` case to another loan officer
- **THEN** the system responds 200, the case shows the new assigned officer and the status is unchanged

#### Scenario: Reassign while waiting on the borrower
- **WHEN** a loan officer reassigns an `INFO_REQUESTED` case
- **THEN** the assigned officer changes and the case stays `INFO_REQUESTED` with its request open

#### Scenario: Invalid target
- **WHEN** a loan officer reassigns a case to an approver, to an unknown user, or to the current assignee
- **THEN** the system responds 422 and nothing changes

#### Scenario: Wrong status
- **WHEN** a loan officer reassigns a `PENDING_APPROVAL` case
- **THEN** the system responds 409

### Requirement: Activity for every change
Sending, completing and withdrawing SHALL each write an activity-history row (actor, action, from→to status, timestamp) in the same transaction as the change. Reassigning SHALL write a row naming the previous and new assignee with the status unchanged.

#### Scenario: History after the loop
- **WHEN** an officer sends a request and then marks the borrower complied
- **THEN** history shows `REFERRED→INFO_REQUESTED` and `INFO_REQUESTED→REFERRED` rows with the officer and timestamps

#### Scenario: History after reassign
- **WHEN** a case is reassigned from Paolo Tan to Joel Reyes
- **THEN** history has a row naming both, with the same status before and after

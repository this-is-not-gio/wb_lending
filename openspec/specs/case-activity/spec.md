# case-activity Specification

## Purpose

An append-only history on each application showing who changed what and when, so case status can always be explained.

## Requirements

### Requirement: Record every state change
Every change to an application's status SHALL record, in the same transaction as the change, the acting user and role, the action, the previous status, the new status, and a timestamp. If the history entry cannot be written, the status change SHALL NOT happen.

#### Scenario: Creation is recorded
- **WHEN** loan officer Paolo Tan creates an application
- **THEN** its history contains one entry: actor Paolo Tan, role loan officer, action "Application submitted", from none, to `SUBMITTED`, with a timestamp

### Requirement: History is append-only
History entries SHALL NOT be editable or deletable through the API.

#### Scenario: No mutation endpoints
- **WHEN** a client sends an update or delete request for a history entry
- **THEN** the system responds 404 or 405 and the entry is unchanged

### Requirement: View history in order
Viewing an application SHALL return its history in chronological order.

#### Scenario: Ordered history
- **GIVEN** an application with several history entries
- **WHEN** a signed-in user views the application
- **THEN** the entries are returned oldest first with actor, action, from, to and timestamp

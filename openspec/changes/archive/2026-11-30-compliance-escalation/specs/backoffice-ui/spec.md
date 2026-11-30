## ADDED Requirements

### Requirement: Compliance navigation
For the Compliance role the sidebar SHALL show Work queues and a Compliance group with AML escalations, and no New application, Email and file intake, Credit committee or Configuration. Hiding is cosmetic; the backend enforces permissions.

#### Scenario: Diane's nav
- **WHEN** Diane is signed in
- **THEN** the nav shows Work queues and a Compliance group with AML escalations, and nothing else

#### Scenario: AML escalations is active
- **WHEN** Diane is on `/compliance/aml-escalations`
- **THEN** the AML escalations item is marked active

#### Scenario: Others have no Compliance group
- **WHEN** any other role is signed in
- **THEN** there is no Compliance group

# Spec Delta

## MODIFIED Requirements

### Requirement: Persistence and viewing
Applications SHALL persist across restarts. Signed-in staff SHALL be able to list applications (newest first, filterable by any status: `SUBMITTED`, `APPROVED`, `REFERRED`, `PENDING_APPROVAL`, `DECLINED`) and view one application with its applicant, product, amount, tenor, status, decision record, review actions, approved terms and activity history.

#### Scenario: Data survives refresh
- **GIVEN** an application was created
- **WHEN** the application is fetched again later, including after an API restart
- **THEN** the same status, amount and tenor are returned

#### Scenario: List order and status filter
- **GIVEN** an approved Maria Santos case and then a referred Joel Reyes case
- **WHEN** a signed-in user lists applications, then lists with status filter `REFERRED`
- **THEN** the first list shows Joel's case first, and the filtered list contains only `REFERRED` applications

#### Scenario: Pending approval filter
- **GIVEN** Joel Reyes's case is `PENDING_APPROVAL` after Paolo's recommendation and Ramon Cruz's case is `REFERRED`
- **WHEN** a signed-in user lists with status filter `PENDING_APPROVAL`
- **THEN** the list contains Joel's case and not Ramon's

#### Scenario: Unknown application
- **WHEN** a user requests an application id that does not exist
- **THEN** the system responds 404 with a problem-details body

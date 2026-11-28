# Spec Delta

## MODIFIED Requirements

### Requirement: Create an application
A loan officer SHALL be able to create an application by giving an applicant, a product, an amount in centavos, a tenor in months and a loan purpose. A created application SHALL first be stored with status `SUBMITTED`, a unique reference, and who created it and when; the automated decision then runs, and the 201 response SHALL show the status after the decision (`SUBMITTED` only if the decision did not complete).

#### Scenario: Valid application is created
- **GIVEN** a signed-in loan officer and the bureau in `NORMAL` mode
- **WHEN** they create an application for Maria Santos, product PL, amount 15000000, tenor 24, purpose "Home renovation"
- **THEN** the system responds 201 with amount 15000000, status `APPROVED`, and history starting with "Application submitted" to `SUBMITTED`

### Requirement: Persistence and viewing
Applications SHALL persist across restarts. Signed-in staff SHALL be able to list applications (newest first, filterable by any status: `SUBMITTED`, `APPROVED`, `REFERRED`, `DECLINED`) and view one application with its applicant, product, amount, tenor, status, decision record and activity history.

#### Scenario: Data survives refresh
- **GIVEN** an application was created
- **WHEN** the application is fetched again later, including after an API restart
- **THEN** the same status, amount and tenor are returned

#### Scenario: List order and status filter
- **GIVEN** an approved Maria Santos case and then a referred Joel Reyes case
- **WHEN** a signed-in user lists applications, then lists with status filter `REFERRED`
- **THEN** the first list shows Joel's case first, and the filtered list contains only `REFERRED` applications

#### Scenario: Unknown application
- **WHEN** a user requests an application id that does not exist
- **THEN** the system responds 404 with a problem-details body

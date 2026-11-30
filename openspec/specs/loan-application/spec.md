# loan-application Specification

## Purpose

Capture, validate, persist and view personal-loan applications for seeded applicants against a configured product's amount and tenor limits.

## Requirements

### Requirement: Seeded personal-loan product
The system SHALL provide a personal-loan product "PL" whose seeded published version `v6` has a minimum amount of ₱20,000.00, a maximum of ₱500,000.00, a tenor of 6 to 36 months, and an auto-approval limit of ₱300,000.00. A product's limits are those of its current published version (see product-configuration). All money values SHALL be exact to the centavo.

#### Scenario: Product limits are available
- **WHEN** a signed-in user requests the product list
- **THEN** product PL is returned with its amount limits in centavos (2000000 to 50000000), tenor 6–36 and auto-approval limit 30000000

### Requirement: Seeded synthetic applicants
The system SHALL provide synthetic applicants covering the demo journeys, including Maria Santos and Joel Reyes, each with date of birth, monthly income, existing monthly obligations, years as customer, and simulated flags (sanctions match, bureau file type) used by later decisioning.

#### Scenario: Applicants are listed
- **WHEN** a signed-in loan officer requests the applicant list
- **THEN** Maria Santos and Joel Reyes are included, and no real personal data is present

### Requirement: Create an application
A loan officer SHALL be able to create an application by giving an applicant, a product, an amount in centavos, a tenor in months, a loan purpose and the ids of the uploaded documents the product requires. A created application SHALL first be stored with status `SUBMITTED`, a unique reference, its attached documents, and who created it and when; the automated decision then runs, and the 201 response SHALL show the status after the decision (`SUBMITTED` only if the decision did not complete).

#### Scenario: Valid application is created
- **GIVEN** a signed-in loan officer and the bureau in `NORMAL` mode
- **WHEN** they create an application for Maria Santos, product PL, amount 15000000, tenor 24, purpose "Home renovation", with a Government ID and a payslip they uploaded
- **THEN** the system responds 201 with amount 15000000, status `APPROVED`, and history starting with "Application submitted" to `SUBMITTED`

### Requirement: Validate against product limits and completeness
The system SHALL reject, on the server, an application whose amount or tenor is outside the product's limits, whose amount is not a whole number of centavos, that is missing a required field, or that references an unknown applicant or product. Documents are optional: the document id list MAY be omitted or empty, and a missing document SHALL NOT cause rejection. Rejected input SHALL NOT be stored.

#### Scenario: Amount below minimum
- **WHEN** a loan officer submits amount 1999999 for product PL
- **THEN** the system responds 422 with a problem-details body naming the amount limit, and nothing is stored

#### Scenario: Amount above maximum
- **WHEN** a loan officer submits amount 50000001 for product PL
- **THEN** the system responds 422 and nothing is stored

#### Scenario: Tenor outside limits
- **WHEN** a loan officer submits tenor 5 or tenor 37 for product PL
- **THEN** the system responds 422 naming the tenor limit, and nothing is stored

#### Scenario: Fractional or non-numeric amount
- **WHEN** a loan officer submits amount 150000.5 or "abc"
- **THEN** the system responds 400 and nothing is stored

#### Scenario: Incomplete application
- **WHEN** a loan officer omits the applicant, product, amount, tenor or purpose
- **THEN** the system responds 400 listing the missing fields, and nothing is stored

#### Scenario: Unknown applicant or product
- **WHEN** a loan officer references an applicant or product id that does not exist
- **THEN** the system responds 422 and nothing is stored

#### Scenario: Required document missing
- **WHEN** a loan officer submits a PL application without a payslip document
- **THEN** the system responds 201 and the application is stored without that document

### Requirement: Persistence and viewing
Applications SHALL persist across restarts. Signed-in staff SHALL be able to list applications (newest first, filterable by any status: `SUBMITTED`, `APPROVED`, `REFERRED`, `PENDING_APPROVAL`, `PENDING_COMMITTEE`, `DECLINED`, `PENDING_CHECKER`, `DISBURSED`) and view one application with its applicant, product, amount, tenor, status, decision record, review actions, approved terms, booking request, loan account, schedule, disbursement and activity history.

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

#### Scenario: Disbursed filter
- **GIVEN** Maria Santos's case is `DISBURSED` and Joel Reyes's case is `APPROVED`
- **WHEN** a signed-in user lists with status filter `DISBURSED`
- **THEN** the list contains Maria's case and not Joel's

#### Scenario: Unknown application
- **WHEN** a user requests an application id that does not exist
- **THEN** the system responds 404 with a problem-details body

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

### Requirement: Offer and signing statuses in the list
Staff SHALL be able to filter the application list by `OFFER_SENT`, `OFFER_ACCEPTED`, `OFFER_DECLINED` and `SIGNED` in addition to the existing statuses, and each SHALL show as its own status badge on the work queue and case page.

#### Scenario: Signed filter
- **GIVEN** Maria Santos's case is `SIGNED` and Joel Reyes's case is `APPROVED`
- **WHEN** a signed-in user lists with status filter `SIGNED`
- **THEN** the list contains Maria's case and not Joel's

#### Scenario: Offer sent filter
- **GIVEN** one case is `OFFER_SENT` and another is `APPROVED`
- **WHEN** a signed-in user lists with status filter `OFFER_SENT`
- **THEN** the list contains only the `OFFER_SENT` case, shown with its own "Offer sent" badge

### Requirement: Applications pin the published product version
An application SHALL be validated against, and pinned to, the product's published version at creation (including drafts converted to applications at submission). Only products with a published version SHALL be listed by `GET /products` or accepted for a new application; referencing a product with no published version SHALL respond 422. Applications that existed before versioning SHALL be pinned to PL `v6`.

#### Scenario: Limits follow the new version
- **GIVEN** PL `v7` with maximum 60000000 is published
- **WHEN** a loan officer creates a PL application for 55000000
- **THEN** it is accepted and pinned to `v7`

#### Scenario: Unpublished product refused
- **GIVEN** SL exists only as draft `v1`
- **WHEN** a loan officer creates an SL application
- **THEN** the system responds 422 and nothing is stored

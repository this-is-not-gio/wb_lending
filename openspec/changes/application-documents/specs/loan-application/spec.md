## MODIFIED Requirements

### Requirement: Create an application
A loan officer SHALL be able to create an application by giving an applicant, a product, an amount in centavos, a tenor in months, a loan purpose and the ids of the uploaded documents the product requires. A created application SHALL first be stored with status `SUBMITTED`, a unique reference, its attached documents, and who created it and when; the automated decision then runs, and the 201 response SHALL show the status after the decision (`SUBMITTED` only if the decision did not complete).

#### Scenario: Valid application is created
- **GIVEN** a signed-in loan officer and the bureau in `NORMAL` mode
- **WHEN** they create an application for Maria Santos, product PL, amount 15000000, tenor 24, purpose "Home renovation", with a Government ID and a payslip they uploaded
- **THEN** the system responds 201 with amount 15000000, status `APPROVED`, and history starting with "Application submitted" to `SUBMITTED`

### Requirement: Validate against product limits and completeness
The system SHALL reject, on the server, an application whose amount or tenor is outside the product's limits, whose amount is not a whole number of centavos, that is missing a required field, that references an unknown applicant or product, or that does not include every document the product requires. Rejected input SHALL NOT be stored.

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
- **WHEN** a loan officer omits the applicant, product, amount, tenor, purpose or document ids
- **THEN** the system responds 400 listing the missing fields, and nothing is stored

#### Scenario: Unknown applicant or product
- **WHEN** a loan officer references an applicant or product id that does not exist
- **THEN** the system responds 422 and nothing is stored

#### Scenario: Required document missing
- **WHEN** a loan officer submits a PL application without a payslip document
- **THEN** the system responds 422 naming the missing document, and nothing is stored

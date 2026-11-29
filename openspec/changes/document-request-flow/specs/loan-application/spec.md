## MODIFIED Requirements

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

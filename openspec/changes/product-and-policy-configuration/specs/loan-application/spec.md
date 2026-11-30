## MODIFIED Requirements

### Requirement: Seeded personal-loan product
The system SHALL provide a personal-loan product "PL" whose seeded published version `v6` has a minimum amount of ₱20,000.00, a maximum of ₱500,000.00, a tenor of 6 to 36 months, and an auto-approval limit of ₱300,000.00. A product's limits are those of its current published version (see product-configuration). All money values SHALL be exact to the centavo.

#### Scenario: Product limits are available
- **WHEN** a signed-in user requests the product list
- **THEN** product PL is returned with its amount limits in centavos (2000000 to 50000000), tenor 6–36 and auto-approval limit 30000000

## ADDED Requirements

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

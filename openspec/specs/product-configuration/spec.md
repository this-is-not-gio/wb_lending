# product-configuration Specification

## Purpose

TBD - created by archiving change product-and-policy-configuration. Update Purpose after archive.

## Requirements

### Requirement: Product versions
The system SHALL keep every loan product as a series of immutable versions. A version holds code, name, core-banking product reference, minimum and maximum amount (integer centavos), minimum and maximum tenor (months), auto-approval limit (centavos), required documents, decision bands (decline below score, approve from score) and the published rule-set version it uses. A version is `DRAFT`, `IN_REVIEW`, `PUBLISHED`, `SUPERSEDED` or `DISCARDED`. At most one version per product is `PUBLISHED`, and at most one is `DRAFT` or `IN_REVIEW`. The seeded product PL is version `v6` using rule set `v4`, bands decline below 600 / approve from 700.

#### Scenario: Seeded product has a published version
- **WHEN** a configuration user requests `GET /config/products/PL`
- **THEN** the response shows published version `v6` with rule set `v4`, bands 600/700, auto-approval limit 30000000, and no draft

#### Scenario: Published versions are never edited
- **GIVEN** PL `v6` is published
- **WHEN** any request tries to change a published or superseded version
- **THEN** the system responds 409 and the version is unchanged

### Requirement: Draft an existing product
A configuration user (`TENANT_ADMIN` or `CREDIT_RISK`) SHALL be able to create a draft of an existing product, prefilled from its published version with the next version number, and edit any field except the code while it is `DRAFT`. A second draft for the same product SHALL be refused while one is open. The draft author SHALL be able to discard it.

#### Scenario: Create and edit a draft
- **GIVEN** PL `v6` is published and no draft exists
- **WHEN** Leo Santiago creates a draft and sets the maximum amount to 60000000
- **THEN** PL has draft `v7` authored by Leo Santiago with maximum 60000000, and `v6` is still the published version

#### Scenario: Only one open draft
- **GIVEN** PL has a draft `v7`
- **WHEN** Celia Ortiz tries to create another PL draft
- **THEN** the system responds 409

### Requirement: Create a new product
A configuration user SHALL be able to create a new product by giving a unique code (2–10 uppercase letters or digits) and all version fields. It is created as draft `v1` and SHALL NOT be offered for applications until published.

#### Scenario: New product starts as an unpublished draft
- **WHEN** Leo Santiago creates product `SL` "Salary loan", ₱10,000–₱300,000, tenor 6–24, auto-approval limit ₱200,000, bands 600/700, rule set `v4`
- **THEN** SL exists as draft `v1`, and `GET /products` does not list SL

#### Scenario: Duplicate code
- **WHEN** a configuration user creates a product with code `PL`
- **THEN** the system responds 409 and nothing is stored

### Requirement: Product validation
The system SHALL reject, on the server with 422 naming the field, a product draft where: an amount is not a positive whole number of centavos; minimum amount exceeds maximum; auto-approval limit exceeds maximum amount; minimum tenor is below 1 or exceeds maximum tenor; decline-below band is not lower than approve-from band or a band is outside 450–820; or the referenced rule set is not `PUBLISHED`. Validation runs on every create and save, so a draft can never hold invalid values.

#### Scenario: Auto-approval limit above maximum
- **WHEN** a draft sets maximum 50000000 and auto-approval limit 60000000
- **THEN** the system responds 422 naming the auto-approval limit, and the draft is unchanged

#### Scenario: Inverted bands
- **WHEN** a draft sets decline below 700 and approve from 650
- **THEN** the system responds 422 naming the bands

#### Scenario: Unpublished rule set
- **GIVEN** rule set `v5` is a draft
- **WHEN** a product draft references rule set `v5`
- **THEN** the system responds 422 naming the rule set

### Requirement: Maker-checker publish
The author SHALL submit a draft for review, which locks it. A configuration user other than the author SHALL either approve and publish it, or return it to `DRAFT`. On publish the previous published version becomes `SUPERSEDED` and the new version is what new applications use. The author SHALL NOT approve or return their own submission, and this SHALL be enforced in the backend.

#### Scenario: Second user publishes
- **GIVEN** Leo Santiago submitted PL `v7`
- **WHEN** Celia Ortiz approves it
- **THEN** PL `v7` is `PUBLISHED`, `v6` is `SUPERSEDED`, and `GET /products` returns PL with maximum from `v7`

#### Scenario: Author cannot approve own change
- **GIVEN** Leo Santiago submitted PL `v7`
- **WHEN** Leo Santiago tries to approve it
- **THEN** the system responds 403 and `v7` stays `IN_REVIEW`

#### Scenario: Return to author
- **GIVEN** Leo Santiago submitted PL `v7`
- **WHEN** Celia Ortiz returns it with a note
- **THEN** `v7` is `DRAFT` again and editable by its author

#### Scenario: New product becomes available
- **GIVEN** SL draft `v1` was submitted by Leo Santiago
- **WHEN** Celia Ortiz approves it
- **THEN** `GET /products` lists SL and a loan officer can create an SL application within its limits

### Requirement: Configuration access
Only `TENANT_ADMIN` and `CREDIT_RISK` SHALL change product configuration. `COMPLIANCE` SHALL read it. Every other role SHALL be refused with 403 on all `/config/products` routes.

#### Scenario: Loan officer refused
- **WHEN** Paolo Tan (loan officer) creates a product draft or reads `GET /config/products`
- **THEN** the system responds 403 and nothing is stored

#### Scenario: Compliance reads only
- **WHEN** Diane Yu reads `GET /config/products` and then tries to create a draft
- **THEN** the read succeeds and the create responds 403

### Requirement: Configuration audit trail
Every product draft creation, edit, submit, return, discard and publish SHALL write one append-only audit row with actor, role, action, target (product code and version), from-status → to-status and timestamp, in the same transaction as the change.

#### Scenario: Publish is audited
- **WHEN** Celia Ortiz publishes PL `v7`
- **THEN** the audit log contains a row by Celia Ortiz, action "Published product", target `PL v7`, from `IN_REVIEW` to `PUBLISHED`

### Requirement: Products screens
The backoffice SHALL show, to configuration users and compliance, a Products list (name, code, core product, amounts, tenors, auto-approval limit, rule set, published version, and any open draft badge) and a product detail page with tabs Overview, Amounts and limits, Decision policy (bands and rule set), Documents and Versions. Configuration users get Create draft, Save, Discard, Submit for review, Approve and publish, Return, and a New product form. Buttons the backend would refuse (e.g. approving your own submission) SHALL be disabled with the reason; the backend still enforces it. Field errors from the server SHALL show next to the field.

#### Scenario: Draft workflow on screen
- **GIVEN** Leo Santiago is signed in
- **WHEN** he opens PL, creates a draft, changes the maximum and submits it
- **THEN** the page shows "In review v7" and the Approve button is disabled with "You submitted this change; a different user must approve it"

## MODIFIED Requirements

### Requirement: Tenant administrator reaches only routes that name the role
The tenant administrator SHALL be allowed only on routes whose role list names `TENANT_ADMIN`, plus `GET /auth/me`. Every other authenticated route, including routes added later without a role list, SHALL respond 403 to this role. Other staff roles are unaffected: a route without a role list stays open to every other signed-in staff role except the deny-by-default roles `BORROWER` (see Borrower reaches only routes that name the role) and `CREDIT_RISK` (see Credit risk role).

#### Scenario: Unlisted route refused
- **WHEN** Leo requests `GET /products`, `GET /applicants` or `GET /applications/drafts`
- **THEN** each response is 403 problem-details

#### Scenario: Own identity allowed
- **WHEN** Leo requests `GET /auth/me`
- **THEN** the response is 200 with his identity and role `TENANT_ADMIN`

#### Scenario: Other roles keep their access
- **WHEN** Paolo requests `GET /products`
- **THEN** the response is 200

#### Scenario: Disabled module answers 404 before the role refusal
- **GIVEN** Leo turned `COLLECTIONS` off
- **WHEN** Leo requests `GET /collections/queue`
- **THEN** the response is 404 with type `/problems/module-disabled`; with the module on it is 403

## ADDED Requirements

### Requirement: Credit risk role
The system SHALL have a `CREDIT_RISK` role with a seeded user Celia Ortiz (credit risk manager). It is deny-by-default: it reaches only routes whose role list names it (the product and policy configuration routes) plus `GET /auth/me`. It has no approval authority and cannot act on applications.

#### Scenario: Credit risk identity
- **WHEN** Celia Ortiz requests `GET /auth/me`
- **THEN** the response is 200 with role `CREDIT_RISK`

#### Scenario: Credit risk lands on Products
- **WHEN** Celia Ortiz signs in to the backoffice
- **THEN** she is taken to `/admin/products`, and the admin navigation shows Products and Policies only

#### Scenario: Credit risk cannot work cases
- **WHEN** Celia Ortiz requests `GET /applications` or `GET /products`
- **THEN** each response is 403

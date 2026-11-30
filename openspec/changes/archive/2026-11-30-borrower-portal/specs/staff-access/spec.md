## ADDED Requirements

### Requirement: Borrower reaches only routes that name the role
The `BORROWER` role SHALL be deny-by-default: a borrower token SHALL reach only routes whose role list names `BORROWER`, plus public routes and `GET /auth/me`. Every other route, including staff routes with no role list such as the application list and detail, SHALL respond 403 problem-details to a borrower.

#### Scenario: Borrower on the application list
- **GIVEN** Maria is signed in as a borrower
- **WHEN** she calls `GET /applications` or `GET /applications/<Joel's id>`
- **THEN** each responds 403 problem-details and returns no application data

#### Scenario: Borrower on every staff route
- **WHEN** a borrower token calls each registered non-portal, non-public route
- **THEN** every one responds 403

#### Scenario: Borrower on a portal route
- **WHEN** Maria calls `GET /portal/applications`
- **THEN** the response is 200

## MODIFIED Requirements

### Requirement: Tenant administrator reaches only routes that name the role
The tenant administrator SHALL be allowed only on routes whose role list names `TENANT_ADMIN`, plus `GET /auth/me`. Every other authenticated route, including routes added later without a role list, SHALL respond 403 to this role. Other staff roles are unaffected: a route without a role list stays open to every other signed-in staff role; `BORROWER` is also deny-by-default (see Borrower reaches only routes that name the role).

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

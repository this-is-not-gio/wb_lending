## ADDED Requirements

### Requirement: Compliance role
The system SHALL have a read-only Compliance role held by the seeded user Diane Yu (`00000000-0000-4000-8000-000000000010`, sign-in `WB-1010`). Compliance SHALL be able to list and view applications and list AML escalations, and SHALL be refused on every route that changes data.

#### Scenario: Sign in as Diane
- **WHEN** a client signs in as Diane Yu
- **THEN** the token identifies Diane Yu with role `COMPLIANCE`, and she appears in the sign-in list

#### Scenario: Compliance can read cases
- **WHEN** Diane requests `GET /applications` or `GET /applications/:id`
- **THEN** the system returns the case data

#### Scenario: Compliance cannot change anything
- **WHEN** Diane sends any non-GET request to any route that does not name the Compliance role, including routes with no role list such as `POST /simulators/borrower/restructure-requests`
- **THEN** the system responds 403 with a problem-details body and nothing changes

#### Scenario: Routes added later stay closed
- **GIVEN** a new non-GET route with no role list
- **WHEN** Diane calls it
- **THEN** the system responds 403, while other non-admin staff roles are unaffected

## MODIFIED Requirements

### Requirement: Tenant administrator reaches only routes that name the role
The tenant administrator SHALL be allowed only on routes whose role list names `TENANT_ADMIN`, plus `GET /auth/me`. Every other authenticated route, including routes added later without a role list, SHALL respond 403 to this role. Other roles except `COMPLIANCE` are unaffected: a route without a role list stays open to them. `COMPLIANCE` is limited by the Compliance role requirement (role-less routes are open to it for `GET` only).

#### Scenario: Unlisted route refused
- **WHEN** Leo requests `GET /products`, `GET /applicants` or `GET /applications/drafts`
- **THEN** each response is 403 problem-details

#### Scenario: Own identity allowed
- **WHEN** Leo requests `GET /auth/me`
- **THEN** the response is 200 with his identity and role `TENANT_ADMIN`

#### Scenario: Other roles keep their access
- **WHEN** Paolo requests `GET /products`
- **THEN** the response is 200

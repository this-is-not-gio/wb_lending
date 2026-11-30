## MODIFIED Requirements

### Requirement: Tenant administrator reaches only routes that name the role
The tenant administrator SHALL be allowed only on routes whose role list names `TENANT_ADMIN`, plus `GET /auth/me`. Every other authenticated route, including routes added later without a role list, SHALL respond 403 to this role, except that while a module is disabled its prefix answers 404 `/problems/module-disabled` to every role, this one included (see tenant-settings). Other roles are unaffected: a route without a role list stays open to every other signed-in role.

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

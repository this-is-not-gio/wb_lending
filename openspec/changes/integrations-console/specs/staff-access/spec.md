## MODIFIED Requirements

### Requirement: Demo sign-in for seeded staff
The system SHALL let a user sign in as one of the seeded human staff users (loan officer, approver, loan operations, loan operations supervisor, tenant administrator) without a password, and SHALL return a signed access token that identifies the user and role. The sign-in SHALL be labelled as simulated demo access. The non-human "Decision engine" actor SHALL NOT be able to sign in and SHALL NOT appear in the sign-in list.

#### Scenario: Sign in as a seeded user
- **GIVEN** the seeded user "Paolo Tan" with role loan officer
- **WHEN** a client signs in as that user
- **THEN** the system returns an access token whose identity is Paolo Tan with role loan officer

#### Scenario: Sign in as the tenant administrator
- **GIVEN** the seeded user "Leo Santiago" with role tenant administrator
- **WHEN** a client signs in as that user
- **THEN** the system returns an access token whose identity is Leo Santiago with role `TENANT_ADMIN`

#### Scenario: Unknown user cannot sign in
- **WHEN** a client signs in with a user id that is not seeded
- **THEN** the system responds 401 with a problem-details body and issues no token

#### Scenario: Decision engine cannot sign in
- **WHEN** a client signs in with the Decision engine id `00000000-0000-4000-8000-000000000000`
- **THEN** the system responds 401 with a problem-details body and issues no token

#### Scenario: Sign-in list shows only people
- **WHEN** the console loads the demo sign-in choices
- **THEN** exactly the five human staff users are listed, including Leo Santiago, and the Decision engine is not

### Requirement: Backend role permissions
The system SHALL enforce role permissions on the server, independent of the user interface. Only a loan officer may create an application. The four case-handling staff roles (loan officer, approver, loan operations, loan operations supervisor) may list and view applications. The tenant administrator SHALL NOT list or view applications.

#### Scenario: Non-officer cannot create an application
- **GIVEN** a user signed in as approver, loan operations or loan operations supervisor
- **WHEN** they submit a new application directly to the API
- **THEN** the system responds 403 with a problem-details body and no application is stored

#### Scenario: Officer can create an application
- **GIVEN** a user signed in as loan officer
- **WHEN** they submit a valid application
- **THEN** the system accepts it

#### Scenario: Tenant administrator cannot read cases
- **GIVEN** a user signed in as tenant administrator
- **WHEN** they request `GET /applications` or `GET /applications/:id`
- **THEN** the system responds 403 with a problem-details body and returns no case data

## ADDED Requirements

### Requirement: Tenant administrator reaches only routes that name the role
The tenant administrator SHALL be allowed only on routes whose role list names `TENANT_ADMIN`, plus `GET /auth/me`. Every other authenticated route, including routes added later without a role list, SHALL respond 403 to this role. Other roles are unaffected: a route without a role list stays open to every other signed-in role.

#### Scenario: Unlisted route refused
- **WHEN** Leo requests `GET /products`, `GET /applicants` or `GET /applications/drafts`
- **THEN** each response is 403 problem-details

#### Scenario: Own identity allowed
- **WHEN** Leo requests `GET /auth/me`
- **THEN** the response is 200 with his identity and role `TENANT_ADMIN`

#### Scenario: Other roles keep their access
- **WHEN** Paolo requests `GET /products`
- **THEN** the response is 200

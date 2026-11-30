# staff-access Specification

## Purpose

Controlled demo access for seeded WhiteBank staff, and backend enforcement of which role may view and act on loan applications.

## Requirements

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

### Requirement: Authenticated access only
Every endpoint except demo sign-in SHALL require a valid access token.

#### Scenario: Missing or invalid token
- **WHEN** a request to any endpoint other than demo sign-in has no token, an expired token, or a tampered token
- **THEN** the system responds 401 with a problem-details body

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

### Requirement: Error responses use problem details
Every error response SHALL use the RFC 9457 problem-details format (type, title, status, detail) and SHALL NOT include secrets, tokens or stack traces.

#### Scenario: Forbidden response body
- **WHEN** a request is rejected for lack of permission
- **THEN** the body contains `status` 403, a readable `title` and `detail`, and no stack trace

### Requirement: Collections role
The system SHALL have a `COLLECTIONS` staff role. The demo staff SHALL include Jun Ramos with that role, available for sign-in. The collections role has no approval authority and cannot create, review, approve or book applications.

#### Scenario: Jun Ramos signs in
- **WHEN** Jun Ramos signs in
- **THEN** his token carries the role `COLLECTIONS`

#### Scenario: Collections cannot act on applications
- **GIVEN** Jun Ramos is signed in
- **WHEN** he tries to create an application
- **THEN** the response is 403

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

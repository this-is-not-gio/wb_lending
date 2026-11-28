# staff-access Specification

## Purpose

Controlled demo access for seeded WhiteBank staff, and backend enforcement of which role may view and act on loan applications.

## Requirements

### Requirement: Demo sign-in for seeded staff
The system SHALL let a user sign in as one of the seeded human staff users (loan officer, approver, loan operations, loan operations supervisor) without a password, and SHALL return a signed access token that identifies the user and role. The sign-in SHALL be labelled as simulated demo access. The non-human "Decision engine" actor SHALL NOT be able to sign in and SHALL NOT appear in the sign-in list.

#### Scenario: Sign in as a seeded user
- **GIVEN** the seeded user "Paolo Tan" with role loan officer
- **WHEN** a client signs in as that user
- **THEN** the system returns an access token whose identity is Paolo Tan with role loan officer

#### Scenario: Unknown user cannot sign in
- **WHEN** a client signs in with a user id that is not seeded
- **THEN** the system responds 401 with a problem-details body and issues no token

#### Scenario: Decision engine cannot sign in
- **WHEN** a client signs in with the Decision engine id `00000000-0000-4000-8000-000000000000`
- **THEN** the system responds 401 with a problem-details body and issues no token

#### Scenario: Sign-in list shows only people
- **WHEN** the console loads the demo sign-in choices
- **THEN** exactly the four human staff users are listed

### Requirement: Authenticated access only
Every endpoint except demo sign-in SHALL require a valid access token.

#### Scenario: Missing or invalid token
- **WHEN** a request to any endpoint other than demo sign-in has no token, an expired token, or a tampered token
- **THEN** the system responds 401 with a problem-details body

### Requirement: Backend role permissions
The system SHALL enforce role permissions on the server, independent of the user interface. Only a loan officer may create an application. All four staff roles may list and view applications.

#### Scenario: Non-officer cannot create an application
- **GIVEN** a user signed in as approver, loan operations or loan operations supervisor
- **WHEN** they submit a new application directly to the API
- **THEN** the system responds 403 with a problem-details body and no application is stored

#### Scenario: Officer can create an application
- **GIVEN** a user signed in as loan officer
- **WHEN** they submit a valid application
- **THEN** the system accepts it

### Requirement: Error responses use problem details
Every error response SHALL use the RFC 9457 problem-details format (type, title, status, detail) and SHALL NOT include secrets, tokens or stack traces.

#### Scenario: Forbidden response body
- **WHEN** a request is rejected for lack of permission
- **THEN** the body contains `status` 403, a readable `title` and `detail`, and no stack trace

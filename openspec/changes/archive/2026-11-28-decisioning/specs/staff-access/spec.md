# Spec Delta

## MODIFIED Requirements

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

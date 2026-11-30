## ADDED Requirements

### Requirement: Collections role
The system SHALL have a `COLLECTIONS` staff role. The demo staff SHALL include Jun Ramos with that role, available for sign-in. The collections role has no approval authority and cannot create, review, approve or book applications.

#### Scenario: Jun Ramos signs in
- **WHEN** Jun Ramos signs in
- **THEN** his token carries the role `COLLECTIONS`

#### Scenario: Collections cannot act on applications
- **GIVEN** Jun Ramos is signed in
- **WHEN** he tries to create an application
- **THEN** the response is 403

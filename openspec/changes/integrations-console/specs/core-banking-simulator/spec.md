## MODIFIED Requirements

### Requirement: Switch endpoints
`GET` and `PUT /simulators/core-banking` and `/simulators/disbursement` SHALL read and set the mode for the tenant administrator only. Other signed-in roles SHALL get 403, unknown modes 400 and unauthenticated calls 401, all as problem-details. A change of mode SHALL be audited as described in `integrations-console`.

#### Scenario: Set outage
- **WHEN** Leo sets core banking to `OUTAGE`
- **THEN** `GET /simulators/core-banking` returns `OUTAGE`

#### Scenario: Other roles refused
- **WHEN** Ella sets disbursement to `OUTAGE`
- **THEN** the response is 403 problem-details and the mode is unchanged

#### Scenario: Unknown mode
- **WHEN** Leo sets disbursement to `BROKEN`
- **THEN** the response is 400 problem-details

#### Scenario: Not signed in
- **WHEN** a request without a token calls a switch endpoint
- **THEN** the response is 401 problem-details

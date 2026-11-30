## MODIFIED Requirements

### Requirement: Mode switch endpoint
`GET /simulators/credit-bureau` SHALL return the current mode and `PUT /simulators/credit-bureau` with `{"mode": ...}` SHALL set it. Only the tenant administrator MAY use it; other signed-in roles SHALL get 403, unauthenticated calls SHALL get 401 and unknown modes 400. A change of mode SHALL be audited as described in `integrations-console`.

#### Scenario: Set outage
- **WHEN** Leo sends PUT with mode `OUTAGE`
- **THEN** the response is 200 and GET returns `OUTAGE`

#### Scenario: Other roles refused
- **WHEN** Paolo sends PUT with mode `OUTAGE`
- **THEN** the response is 403 problem-details and the mode is unchanged

#### Scenario: Unknown mode
- **WHEN** Leo sends PUT with mode `BROKEN`
- **THEN** the response is 400 problem-details and the mode is unchanged

#### Scenario: Not signed in
- **WHEN** PUT is sent without a token
- **THEN** the response is 401

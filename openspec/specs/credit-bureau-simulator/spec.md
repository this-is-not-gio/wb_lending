# credit-bureau-simulator Specification

## Purpose

Simulate the credit bureau behind its own interface, with a switch that injects outage and timeout failures, so the decision flow can be demonstrated and tested without any real provider.

## Requirements

### Requirement: Simulated bureau file
The bureau simulator SHALL return the seeded applicant's bureau file type (`FULL`, `THIN` or `NONE`) and SHALL never contact a real provider.

#### Scenario: Seeded file returned
- **WHEN** the mode is `NORMAL` and the bureau is asked for Joel Reyes
- **THEN** it returns file type `THIN`

### Requirement: Failure modes
The simulator SHALL support modes `NORMAL`, `OUTAGE` and `TIMEOUT`. `OUTAGE` SHALL fail immediately; `TIMEOUT` SHALL not answer within the configured bureau timeout. Both SHALL be reported to the decision as bureau unavailable.

#### Scenario: Outage
- **WHEN** the mode is `OUTAGE`
- **THEN** a bureau request fails at once as unavailable

#### Scenario: Timeout bounded
- **WHEN** the mode is `TIMEOUT` and `BUREAU_TIMEOUT_MS` is 300
- **THEN** the bureau call is reported unavailable no earlier than 300 ms and no later than 800 ms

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

### Requirement: Mode starts as configured
On start-up the mode SHALL come from `BUREAU_MODE` (default `NORMAL`). A mode changed through the endpoint SHALL last until the API restarts.

#### Scenario: Default
- **WHEN** the API starts without `BUREAU_MODE`
- **THEN** GET returns `NORMAL`

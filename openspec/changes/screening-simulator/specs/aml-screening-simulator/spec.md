## ADDED Requirements

### Requirement: Simulated AML screening
The system SHALL screen an applicant for sanctions and watchlist matches only through an `AmlScreening` interface, implemented by a simulator that returns the seeded applicant's match flag and never contacts a real provider.

#### Scenario: Match returned
- **WHEN** the mode is `NORMAL` and the simulator screens Carlos Mendoza (seeded sanctions match)
- **THEN** it returns a match

#### Scenario: No match returned
- **WHEN** the mode is `NORMAL` and the simulator screens Maria Santos
- **THEN** it returns no match

### Requirement: Screening failure modes
The simulator SHALL support modes `NORMAL`, `OUTAGE` and `TIMEOUT`. `OUTAGE` SHALL fail at once; `TIMEOUT` SHALL not answer within the configured screening timeout. Both SHALL be reported to the decision as screening unavailable. On start-up the mode SHALL come from `AML_SCREENING_MODE` (default `NORMAL`) and the timeout from `SCREENING_TIMEOUT_MS`; a mode changed at runtime lasts until the API restarts.

#### Scenario: Outage
- **WHEN** the mode is `OUTAGE`
- **THEN** a screening request fails at once as unavailable

#### Scenario: Timeout bounded
- **WHEN** the mode is `TIMEOUT` and `SCREENING_TIMEOUT_MS` is 300
- **THEN** the screening call is reported unavailable no earlier than 300 ms and no later than 800 ms

#### Scenario: Default mode
- **WHEN** the API starts without `AML_SCREENING_MODE`
- **THEN** the mode is `NORMAL`

### Requirement: Screening switch endpoint
`GET /simulators/aml-screening` SHALL return the current mode and `PUT /simulators/aml-screening` with `{"mode": ...}` SHALL set it, for the tenant administrator only. Other signed-in roles SHALL get 403, unauthenticated calls 401 and unknown modes 400. A change of mode SHALL write an `admin_audit` row, and setting the current mode SHALL write none, as for the other switches.

#### Scenario: Leo sets outage
- **WHEN** Leo sends PUT with mode `OUTAGE`
- **THEN** the response is 200, GET returns `OUTAGE` and one audit row records `aml-screening` from `NORMAL` to `OUTAGE`

#### Scenario: Other roles refused
- **WHEN** Paolo sends PUT with mode `OUTAGE`
- **THEN** the response is 403 problem-details and the mode is unchanged

#### Scenario: Unknown mode
- **WHEN** Leo sends PUT with mode `BROKEN`
- **THEN** the response is 400 problem-details and the mode is unchanged

### Requirement: Screening in the integrations console
The AML screening adapter SHALL appear in `GET /admin/integrations` as category "KYC / AML", provider "Simulated screening", fallback "Route to manual review", and every screening call SHALL be written to the integration call log with service `aml-screening` and operation `screen`, classified like other adapters.

#### Scenario: Listed with fallback
- **WHEN** Leo requests `GET /admin/integrations`
- **THEN** a row with key `aml-screening`, provider mode `SIMULATED` and fallback "Route to manual review" is included

#### Scenario: Outage logged
- **GIVEN** Leo set AML screening to `OUTAGE`
- **WHEN** Paolo submits an application
- **THEN** a call row with service `aml-screening` and outcome `OUTAGE` exists for that application

### Requirement: Screening outage banner
When AML screening is not Normal the Integrations screen SHALL show a banner reading "AML screening unavailable. New applications are routed to manual review and are never auto-approved."

#### Scenario: Banner on the screen
- **GIVEN** AML screening is in Outage
- **WHEN** Leo opens `/admin/integrations`
- **THEN** the banner "AML screening unavailable. New applications are routed to manual review and are never auto-approved." is shown and the row has an Outage status

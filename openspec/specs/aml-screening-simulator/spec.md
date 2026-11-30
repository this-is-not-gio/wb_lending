# aml-screening-simulator Specification

## Purpose

TBD - created by archiving change screening-simulator. Update Purpose after archive.

## Requirements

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

### Requirement: Screening retries and circuit breaker
Each screening request SHALL be bounded by `SCREENING_TIMEOUT_MS` per try (default 3000) and retried up to `SCREENING_RETRIES` times (default 2) with backoff after an outage or timeout. After 5 unavailable results in a row the circuit SHALL open for 60 seconds, during which requests are reported unavailable without calling the simulator and are logged with outcome `OUTAGE`. Setting the screening mode SHALL reset the circuit.

#### Scenario: Recovers on retry
- **GIVEN** the simulator fails once and then answers
- **WHEN** a screening request is made
- **THEN** the result is available and the call log has one `OUTAGE` and one `OK` row

#### Scenario: Circuit opens
- **GIVEN** 5 screening requests in a row were unavailable
- **WHEN** a sixth request is made within 60 seconds
- **THEN** it is reported unavailable without calling the simulator

#### Scenario: Restore resets the circuit
- **GIVEN** the circuit is open
- **WHEN** Leo sets AML screening to `NORMAL`
- **THEN** the next screening request calls the simulator and returns its answer

### Requirement: Degraded-service status for all staff
`GET /integrations/status` SHALL be available to every signed-in staff member and SHALL list each simulated service whose mode is not `NORMAL`, with its label, mode and banner text. The backoffice SHALL show a single banner on every page while any service is degraded; with several degraded services it SHALL show their count and let the user step through each service's message.

#### Scenario: Officer sees the outage
- **GIVEN** Leo set AML screening to `OUTAGE`
- **WHEN** Paolo opens any backoffice page
- **THEN** the banner "AML screening unavailable. New applications are routed to manual review and are never auto-approved." is shown

#### Scenario: Several outages in one banner
- **GIVEN** the credit bureau, AML screening and core banking are all in `OUTAGE`
- **WHEN** Paolo opens any backoffice page
- **THEN** one banner reads "3 services degraded" with the first service's message and "1 of 3", and the next arrow shows the AML screening message with "2 of 3"

#### Scenario: All healthy
- **WHEN** every service is `NORMAL`
- **THEN** `GET /integrations/status` returns an empty list and no banner is shown

### Requirement: Cases awaiting screening after restore
The system SHALL list referred or pending-approval cases whose latest screening check is unavailable (`GET /applications?awaiting=aml-screening`), the referral queue SHALL offer an "Awaiting AML screening" filter, and the `aml-screening` integrations row SHALL show their count. Cases SHALL NOT be re-screened automatically.

#### Scenario: Held cases listed
- **GIVEN** Maria's case was referred with `AML_UNAVAILABLE` and screening is restored
- **WHEN** Paolo filters the referral queue by "Awaiting AML screening"
- **THEN** Maria's case is listed, and after a clear re-screen it is no longer listed

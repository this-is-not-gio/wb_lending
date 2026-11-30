# integrations-console Specification

## Purpose

TBD - created by archiving change integrations-console. Update Purpose after archive.

## Requirements

### Requirement: Integration registry
`GET /admin/integrations` SHALL return one row per registered simulated adapter (initially credit bureau, core banking and disbursement) with key, category, provider label, provider mode (always `SIMULATED`), switch mode, status, fallback text and last call. Status SHALL be `HEALTHY` for `NORMAL`, otherwise `OUTAGE` or `TIMEOUT` to match the mode. The last call SHALL be the newest call row for that adapter, or null. The response SHALL list `SANDBOX` and `LIVE` as unavailable.

#### Scenario: Leo sees every adapter
- **GIVEN** Leo Santiago is signed in and nothing has been switched
- **WHEN** he requests `GET /admin/integrations`
- **THEN** three rows are returned, each with provider mode `SIMULATED`, status `HEALTHY` and a fallback text, and the credit bureau fallback reads "Route to manual review"

#### Scenario: Status follows the switch
- **GIVEN** the credit bureau is set to `OUTAGE`
- **WHEN** Leo requests `GET /admin/integrations`
- **THEN** the credit bureau row has mode `OUTAGE` and status `OUTAGE`, and the other rows are still `HEALTHY`

#### Scenario: Last call shown
- **GIVEN** a booking confirm has just failed with core banking in `TIMEOUT`
- **WHEN** Leo requests `GET /admin/integrations`
- **THEN** the core banking row's last call has outcome `TIMEOUT`

#### Scenario: Sandbox and live unavailable
- **WHEN** Leo requests `GET /admin/integrations`
- **THEN** the response lists `SANDBOX` and `LIVE` as not available in this environment

### Requirement: Tenant administrator only
`GET /admin/integrations`, `GET /admin/integration-calls`, `GET /admin/audit` and every `/simulators/*` route SHALL be allowed only to the `TENANT_ADMIN` role. Other signed-in roles SHALL get 403 and a request without a token SHALL get 401, both as problem-details.

#### Scenario: Other roles refused
- **WHEN** Paolo (loan officer), Rina (approver), Marco (loan operations) or Ella (supervisor) calls `GET /admin/integrations`, `GET /admin/integration-calls`, `GET /admin/audit` or `PUT /simulators/credit-bureau`
- **THEN** each response is 403 with a problem-details body and no mode changes

#### Scenario: Not signed in
- **WHEN** `GET /admin/integrations` is sent without a token
- **THEN** the response is 401

### Requirement: Switch changes are audited
A successful `PUT /simulators/<service>` that changes the mode SHALL write one `admin_audit` row (actor id, name and role; action `SIMULATOR_MODE_SET`; target service key; from value; to value; time) before the mode takes effect. If the audit row cannot be written the mode SHALL NOT change. A `PUT` that sets the mode the service already has SHALL return 200 and write no row. An unknown mode SHALL be 400 problem-details and change nothing.

#### Scenario: Switch is recorded
- **GIVEN** the credit bureau is `NORMAL`
- **WHEN** Leo sets it to `OUTAGE`
- **THEN** one audit row says Leo set `credit-bureau` from `NORMAL` to `OUTAGE`, and `GET /simulators/credit-bureau` returns `OUTAGE`

#### Scenario: Same mode writes nothing
- **GIVEN** core banking is `NORMAL`
- **WHEN** Leo sets core banking to `NORMAL`
- **THEN** the response is 200 and the audit row count is unchanged

#### Scenario: Unknown mode
- **WHEN** Leo sets disbursement to `BROKEN`
- **THEN** the response is 400 problem-details, the mode is unchanged and no audit row is written

#### Scenario: Audit failure blocks the change
- **GIVEN** the audit insert fails
- **WHEN** Leo sets the credit bureau to `OUTAGE`
- **THEN** the response is an error and the bureau mode is still `NORMAL`

### Requirement: Append-only admin audit and call log
The database SHALL reject every `UPDATE` and `DELETE` on `admin_audit` and on `integration_call`.

#### Scenario: Audit row cannot be changed
- **GIVEN** an `admin_audit` row exists
- **WHEN** an `UPDATE` or `DELETE` is run against it
- **THEN** the database raises an error and the row is unchanged

#### Scenario: Call row cannot be changed
- **GIVEN** an `integration_call` row exists
- **WHEN** an `UPDATE` or `DELETE` is run against it
- **THEN** the database raises an error and the row is unchanged

### Requirement: Every external call is logged
Each call the system makes to a registered adapter (initially the credit bureau, core banking and disbursement) SHALL write one `integration_call` row with service, operation, application id (when the call belongs to a case), outcome `OK`, `OUTAGE`, `TIMEOUT` or `ERROR`, latency in milliseconds and time. A failed call SHALL still be logged. The row SHALL NOT contain request or response payloads. A failure to write the row SHALL NOT fail or change the outcome of the call.

#### Scenario: Successful bureau call logged
- **WHEN** an application is submitted with the bureau `NORMAL`
- **THEN** one row exists with service `credit-bureau`, that application's id and outcome `OK`

#### Scenario: Bureau outage logged
- **GIVEN** Leo set the credit bureau to `OUTAGE`
- **WHEN** Paolo submits an application
- **THEN** the case is referred with "Credit bureau unavailable" and a call row with outcome `OUTAGE` exists

#### Scenario: Core banking timeout then retry
- **GIVEN** an approved case with booking prepared, and core banking set to `TIMEOUT`
- **WHEN** Ella confirms, then Leo restores core banking to `NORMAL`, then Ella confirms again with a new idempotency key (a repeat of the failed key replays the stored 503 by design)
- **THEN** the first confirm fails as retryable (503), the case is still `PENDING_CHECKER`, the retry succeeds, exactly one loan account exists, and the call log shows a `TIMEOUT` row followed by an `OK` row for core banking

#### Scenario: Calls carry no payload
- **WHEN** any call is logged
- **THEN** the row has only the listed columns and the response of `GET /admin/integration-calls` has no request or response body fields

#### Scenario: Logging failure is harmless
- **GIVEN** the call log insert fails
- **WHEN** an application is submitted with the bureau `NORMAL`
- **THEN** the decision is made and stored as usual

### Requirement: Call log and audit read endpoints
`GET /admin/integration-calls` SHALL return call rows newest first, filtered by `service` when given, capped by `limit` (default 50, maximum 200). `GET /admin/audit` SHALL return `admin_audit` rows newest first with the same `limit`. An unknown `service` or a `limit` outside 1–200 SHALL be 400 problem-details.

#### Scenario: Newest first and filtered
- **GIVEN** a bureau call and then a core banking call were logged
- **WHEN** Leo requests `GET /admin/integration-calls?service=core-banking`
- **THEN** only core banking rows are returned

#### Scenario: Limit respected
- **GIVEN** 60 call rows exist
- **WHEN** Leo requests `GET /admin/integration-calls` without a limit
- **THEN** 50 rows are returned, newest first

#### Scenario: Bad filter
- **WHEN** Leo requests `GET /admin/integration-calls?service=foo` or `?limit=500`
- **THEN** the response is 400 problem-details

#### Scenario: Audit list
- **GIVEN** Leo made two switch changes
- **WHEN** he requests `GET /admin/audit`
- **THEN** both rows are returned, newest first, each with from and to values

### Requirement: Integrations screen
The backoffice SHALL provide `/admin/integrations` with tabs **Providers** and **Call log**, built from shadcn components in the design system's colours and typography. Providers SHALL be a table of Category, Provider, Mode ("Simulated" pill), Status (Healthy, Outage or Timeout), Last call, If unavailable, and a mode select (Normal, Outage, Timeout) with "Restore" when not Normal. Sandbox and live SHALL be disabled ("Not available in this environment").

#### Scenario: Providers tab
- **WHEN** Leo opens `/admin/integrations`
- **THEN** the Providers tab lists every registered provider, including the credit bureau, core banking and disbursement, each with a "Simulated" pill, a status and an "If unavailable" text

#### Scenario: Restore
- **GIVEN** core banking is in Timeout
- **WHEN** Leo presses Restore on its row
- **THEN** the switch action is called with `core-banking` and `NORMAL`

#### Scenario: Sandbox and live disabled
- **WHEN** the Providers tab renders
- **THEN** Sandbox and Live are disabled and read "Not available in this environment"

#### Scenario: Switch refused
- **GIVEN** the switch action returns a problem
- **WHEN** Leo changes a mode
- **THEN** the problem's detail is shown in an alert and the select returns to the stored mode

#### Scenario: Not the administrator
- **WHEN** a loan officer opens `/admin/integrations` directly
- **THEN** the API's 403 is shown as an access-denied message and no adapter data is shown

### Requirement: Outage banner and configuration activity
When an adapter is not Normal the Integrations screen SHALL show a banner naming it and its fallback; the credit bureau banner SHALL read "Credit bureau unavailable. New applications are routed to manual review instead of being declined." A "Configuration activity" card SHALL list the most recent audit rows as "<name> set <service> mode <from> → <to>" with the time.

#### Scenario: Switching from the screen
- **WHEN** Leo chooses Outage for the credit bureau
- **THEN** the switch action is called with `credit-bureau` and `OUTAGE`, the banner "Credit bureau unavailable. New applications are routed to manual review instead of being declined." appears and the activity card shows the new row

#### Scenario: No banner when healthy
- **WHEN** every adapter is Normal
- **THEN** no banner is shown

### Requirement: Call log tab
The Call log tab SHALL be a table (Time, Service, Operation, Case, Outcome, Latency) with a service filter, newest first, showing a failed call's outcome in a danger tone.

#### Scenario: Call log tab
- **WHEN** Leo opens the Call log tab
- **THEN** rows show Time, Service, Operation, Case reference, Outcome and Latency, a failed call's outcome is in a danger tone, and an empty log reads "No calls yet."

#### Scenario: Filter by service
- **WHEN** Leo picks Core banking in the service filter
- **THEN** only core banking rows are shown

### Requirement: Case page has no switches
The case page's Next action card SHALL NOT show any simulator switch. When a booking has failed as retryable, the card SHALL show "Core banking unavailable: retry when restored" (or "Disbursement unavailable: retry when restored", matching the stored error) next to the supervisor's retry action.

#### Scenario: Switches gone
- **WHEN** loan operations or the supervisor opens a case that is `APPROVED` or `PENDING_CHECKER`
- **THEN** no core banking or disbursement select is shown

#### Scenario: Retryable failure hint
- **GIVEN** a booking whose last error is "core banking unavailable"
- **WHEN** Ella opens the case
- **THEN** the card shows "Core banking unavailable: retry when restored" and the confirm action is still available

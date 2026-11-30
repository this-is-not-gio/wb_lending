# tenant-settings Specification

## Purpose

TBD - created by archiving change tenant-settings. Update Purpose after archive.

## Requirements

### Requirement: Tenant card
`GET /admin/tenant` SHALL return the tenant's name, region, currency, languages and holiday calendar from configuration, together with the module states. The values SHALL be "Kalinaw Bank", "Manila (Asia/Manila)", "PHP", English and Filipino, and "PH 2026 BSP calendar" unless configuration overrides the name. It SHALL be read-only: no endpoint changes these values. Only the tenant administrator MAY call it.

#### Scenario: Leo reads the tenant
- **WHEN** Leo requests `GET /admin/tenant`
- **THEN** the response has name "Kalinaw Bank", region "Manila (Asia/Manila)", currency `PHP`, languages `en` and `fil`, the BSP calendar label, and both modules enabled

#### Scenario: Other roles refused
- **WHEN** Rina requests `GET /admin/tenant`
- **THEN** the response is 403 problem-details

### Requirement: Module flags
The system SHALL keep one flag per optional module, `COLLECTIONS` and `EMAIL_INTAKE`, both enabled on a fresh database. `PUT /admin/tenant/modules/:key` with `{"enabled": true|false}` SHALL set a flag for the tenant administrator only. An unknown key SHALL be 404 and a non-boolean `enabled` 400, both problem-details. A change SHALL write one `admin_audit` row (action `MODULE_SET`, target the key, from and to `ON` or `OFF`); setting the current state SHALL return 200 and write no row.

#### Scenario: Both on by default
- **WHEN** Leo requests `GET /admin/tenant` on a fresh database
- **THEN** `COLLECTIONS` and `EMAIL_INTAKE` are both enabled

#### Scenario: Toggle is audited
- **WHEN** Leo turns `COLLECTIONS` off
- **THEN** the response is 200, `GET /admin/tenant` shows it disabled, and one audit row says Leo set `COLLECTIONS` from `ON` to `OFF`

#### Scenario: Same state writes nothing
- **GIVEN** `EMAIL_INTAKE` is on
- **WHEN** Leo sets it on again
- **THEN** the response is 200 and the audit row count is unchanged

#### Scenario: Non-admin refused
- **WHEN** Paolo sends `PUT /admin/tenant/modules/COLLECTIONS` with `{"enabled": false}`
- **THEN** the response is 403 problem-details and the flag is unchanged

#### Scenario: Bad input
- **WHEN** Leo sends an unknown key, or `{"enabled": "no"}`
- **THEN** the response is 404 for the key and 400 for the body, and no row is written

### Requirement: Disabled modules are enforced in the backend
While a module is disabled, every route under its prefix (`/collections` for `COLLECTIONS`, `/intake` for `EMAIL_INTAKE`) SHALL respond 404 problem-details of type `/problems/module-disabled`, to every signed-in user whatever their role (a missing token is still 401). Stored records SHALL be kept and SHALL be available again when the module is turned back on. The restructuring and write-off routes (`/collections/restructures`, `/collections/write-offs`) sit under `/collections`, so they follow the `COLLECTIONS` flag. The clock and borrower simulators (`/simulators/clock`, `/simulators/borrower`) are deliberately outside the prefix table and stay available. Other routes SHALL be unaffected.

#### Scenario: Collections off
- **GIVEN** Leo turned `COLLECTIONS` off
- **WHEN** Jun requests `GET /collections/queue`
- **THEN** the response is 404 with type `/problems/module-disabled`

#### Scenario: Back on, records intact
- **GIVEN** `COLLECTIONS` was turned off and then on again
- **WHEN** Jun requests `GET /collections/queue`
- **THEN** the response is 200 and the loans and their history are as before

#### Scenario: Restructuring and write-offs follow Collections
- **GIVEN** Leo turned `COLLECTIONS` off
- **WHEN** Rina requests `GET /collections/restructures` and `GET /collections/write-offs`
- **THEN** both responses are 404 with type `/problems/module-disabled` (Jun gets the same); with `COLLECTIONS` back on, both are 200 and the data is as before

#### Scenario: Intake off
- **GIVEN** Leo turned `EMAIL_INTAKE` off
- **WHEN** Paolo requests `GET /intake/batches`
- **THEN** the response is 404 with type `/problems/module-disabled`, and his drafts are still listed by `GET /applications/drafts`

#### Scenario: Other routes unaffected
- **GIVEN** both modules are off
- **WHEN** Paolo requests `GET /applications`
- **THEN** the response is 200

### Requirement: Module 404 precedence and path matching
The module-disabled 404 SHALL take precedence over the role refusals (403) of those routes and of the tenant administrator's deny-by-default rule while the module is off; those refusals SHALL apply again when it is on. The path SHALL be matched without regard to letter case, query string, or repeated or trailing slashes. `apps/api/src/setup.ts` collapses repeated slashes before routing (Express does not route `//`), and the guard handles letter case, query string and the trailing slash.

#### Scenario: Role refusals do not leak a disabled module
- **GIVEN** Leo turned `COLLECTIONS` off
- **WHEN** Rina (approver) and Leo each request `GET /collections/queue`
- **THEN** both responses are 404 with type `/problems/module-disabled`; with the module on again, both get 403

#### Scenario: Letter case and slashes do not bypass
- **GIVEN** `EMAIL_INTAKE` is off
- **WHEN** Paolo requests `GET /Intake/batches`, `GET /INTAKE//batches/` or `GET /intake/batches?x=1`
- **THEN** each response is 404 with type `/problems/module-disabled`

### Requirement: Enabled modules in the identity response
`GET /auth/me` SHALL include `enabledModules`, the keys of the modules that are currently enabled, for every role.

#### Scenario: Modules listed
- **GIVEN** `COLLECTIONS` is off
- **WHEN** Paolo requests `GET /auth/me`
- **THEN** `enabledModules` is `["EMAIL_INTAKE"]`

### Requirement: Users and roles list
`GET /admin/users` SHALL list the seeded human staff (not the Decision engine) with id, name, role, approval limit in integer centavos and allowed grades, for the tenant administrator only. It SHALL be read-only.

#### Scenario: Staff listed with Rina's limit
- **WHEN** Leo requests `GET /admin/users`
- **THEN** every seeded human staff member is listed, Rina Aquino has limit 100000000 centavos and grades A, B, C, and the Decision engine is not listed

#### Scenario: Other roles refused
- **WHEN** Marco requests `GET /admin/users`
- **THEN** the response is 403 problem-details

### Requirement: Tenant settings screen
The backoffice SHALL provide `/admin/tenant` with a tenant card (name, region, currency, languages, holiday calendar) and a Modules card with one switch per module. Turning a module off SHALL ask for confirmation with "Its screens leave the navigation for everyone. Existing records are kept." and call the API only after Confirm; turning one on SHALL not ask. A refused change SHALL show the problem's detail and leave the switch at the stored state.

#### Scenario: Cards shown
- **WHEN** Leo opens `/admin/tenant`
- **THEN** the Kalinaw Bank card and a Modules card with Collections and Email and file intake switches are shown

#### Scenario: Turn off needs confirmation
- **WHEN** Leo switches Collections off
- **THEN** a dialog shows the warning, nothing is saved until he presses Confirm, and Cancel leaves the switch on

#### Scenario: Turn on directly
- **GIVEN** Collections is off
- **WHEN** Leo switches it on
- **THEN** the API is called at once without a dialog

#### Scenario: Refused change
- **GIVEN** the API returns a problem
- **WHEN** Leo confirms a change
- **THEN** the problem's detail is shown and the switch returns to the stored state

### Requirement: Users and roles screen
The backoffice SHALL provide `/admin/users`, a read-only table with columns Person, Role, Scope and Sign-in. Scope SHALL read "Authority ₱1,000,000 · grades A–C" for an approver with a limit and "—" otherwise; Sign-in SHALL read "Simulated SSO".

#### Scenario: Users table
- **WHEN** Leo opens `/admin/users`
- **THEN** each seeded person is a row, Rina's scope reads "Authority ₱1,000,000 · grades A–C", and every Sign-in cell reads "Simulated SSO"

### Requirement: Audit log screen
The backoffice SHALL provide `/admin/audit` listing the configuration activity, newest first, with Time, Person, Action, Target and Change (from → to), and an empty state "No configuration changes yet."

#### Scenario: Audit rows shown
- **GIVEN** Leo switched the credit bureau to Outage and turned Collections off
- **WHEN** he opens `/admin/audit`
- **THEN** both changes are listed newest first with their from → to values

#### Scenario: Empty
- **GIVEN** no admin action has been recorded
- **WHEN** Leo opens `/admin/audit`
- **THEN** "No configuration changes yet." is shown

### Requirement: Disabled module page
When the API answers a module page with `/problems/module-disabled`, the backoffice SHALL show "This module is turned off. Ask your tenant administrator to turn it on." instead of a generic error.

#### Scenario: Collections page while off
- **GIVEN** Collections is off
- **WHEN** Jun opens `/collections`
- **THEN** the page shows "This module is turned off. Ask your tenant administrator to turn it on."

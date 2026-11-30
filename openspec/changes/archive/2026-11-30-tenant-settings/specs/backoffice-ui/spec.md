## ADDED Requirements

### Requirement: Navigation follows module flags
The sidebar SHALL hide the entry of a module that is disabled, for every role, using the modules reported by `GET /auth/me`. Hiding is cosmetic; the backend enforces the flag.

#### Scenario: Collections entry hidden
- **GIVEN** `COLLECTIONS` is not in the user's `enabledModules`
- **WHEN** the collections team member's sidebar renders
- **THEN** the Collections item is not shown

#### Scenario: Intake entry hidden
- **GIVEN** `EMAIL_INTAKE` is not in `enabledModules`
- **WHEN** a loan officer's sidebar renders
- **THEN** Email and file intake is not shown and New application still is

#### Scenario: All modules on
- **GIVEN** both modules are enabled
- **WHEN** their entries apply to the role
- **THEN** they are shown as before

### Requirement: Approver sub-features follow Collections
The approver's Restructuring and Write-offs entries SHALL be hidden while `COLLECTIONS` is disabled, because both are Collections sub-features. Their pages SHALL show the disabled-module notice when the API answers `/problems/module-disabled`.

#### Scenario: Restructuring and Write-offs hidden while Collections is off
- **GIVEN** `COLLECTIONS` is not in `enabledModules`
- **WHEN** Rina's sidebar renders
- **THEN** Restructuring and Write-offs are not shown and Credit committee still is; with Collections on both are shown

#### Scenario: Restructuring and Write-offs pages show the notice
- **GIVEN** Collections is off
- **WHEN** Rina opens `/restructuring` or `/write-offs`
- **THEN** each page shows "This module is turned off. Ask your tenant administrator to turn it on."

### Requirement: Configuration group pages
The tenant administrator's Configuration group SHALL list Integrations, Tenant settings, Users and roles and Audit log, each marked active on its own page.

#### Scenario: Four items
- **WHEN** Leo is signed in
- **THEN** the Configuration group lists Integrations, Tenant settings, Users and roles and Audit log

#### Scenario: Active item
- **WHEN** Leo is on `/admin/users`
- **THEN** Users and roles is marked active and Integrations is not

## MODIFIED Requirements

### Requirement: Sidebar application shell
Every authenticated backoffice page SHALL be wrapped in a sidebar shell that shows the WhiteBank logo, navigation (Work queues, plus New application for loan officers and Credit committee for approvers; for the tenant administrator a Configuration group with Integrations, Tenant settings, Users and roles and Audit log instead of Work queues) with the current page marked active, the signed-in user's name and role, and a Switch role action. Hiding navigation by role is cosmetic; the backend continues to enforce permissions.

#### Scenario: Officer sees New application
- **WHEN** a loan officer is signed in
- **THEN** the nav items are Work queues and New application

#### Scenario: Approver does not see New application
- **WHEN** an approver is signed in
- **THEN** the nav items include Work queues but not New application

#### Scenario: Tenant administrator sees Configuration
- **WHEN** the tenant administrator is signed in
- **THEN** the nav shows a Configuration group with Integrations, Tenant settings, Users and roles and Audit log, and no Work queues or New application; for every other role there is no Configuration group

#### Scenario: Current page is active
- **WHEN** the user is on `/cases/new`
- **THEN** the New application item is marked active and Work queues is not

#### Scenario: Integrations is active
- **WHEN** the tenant administrator is on `/admin/integrations`
- **THEN** the Integrations item is marked active

#### Scenario: Switch role
- **WHEN** the user selects Switch role
- **THEN** the session is cleared and the sign-in page is shown

#### Scenario: Approver sees Credit committee
- **WHEN** an approver is signed in
- **THEN** the nav includes Credit committee; for a loan officer, loan operations or the ops supervisor it does not

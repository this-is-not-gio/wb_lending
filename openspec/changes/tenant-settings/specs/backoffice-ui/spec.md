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

### Requirement: Configuration group pages
The tenant administrator's Configuration group SHALL list Integrations, Tenant settings, Users and roles and Audit log, each marked active on its own page.

#### Scenario: Four items
- **WHEN** Leo is signed in
- **THEN** the Configuration group lists Integrations, Tenant settings, Users and roles and Audit log

#### Scenario: Active item
- **WHEN** Leo is on `/admin/users`
- **THEN** Users and roles is marked active and Integrations is not

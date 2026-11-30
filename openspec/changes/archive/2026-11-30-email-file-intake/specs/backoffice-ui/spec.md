## MODIFIED Requirements

### Requirement: Sidebar application shell
Every authenticated backoffice page SHALL be wrapped in a sidebar shell that shows the WhiteBank logo, navigation (Work queues, plus New application and Email and file intake for loan officers and Credit committee for approvers; for the tenant administrator a Configuration group with Integrations instead of Work queues) with the current page marked active, the signed-in user's name and role, and a Switch role action. Hiding navigation by role is cosmetic; the backend continues to enforce permissions.

#### Scenario: Officer sees New application
- **WHEN** a loan officer is signed in
- **THEN** the nav items are Work queues, New application and Email and file intake

#### Scenario: Approver does not see New application
- **WHEN** an approver is signed in
- **THEN** the nav items include Work queues but not New application or Email and file intake

#### Scenario: Tenant administrator sees Configuration
- **WHEN** the tenant administrator is signed in
- **THEN** the nav shows a Configuration group with Integrations, and no Work queues or New application; for every other role there is no Configuration group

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

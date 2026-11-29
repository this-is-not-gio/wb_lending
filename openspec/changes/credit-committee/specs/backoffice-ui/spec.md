## MODIFIED Requirements

### Requirement: Sidebar application shell
Every authenticated backoffice page SHALL be wrapped in a sidebar shell that shows the WhiteBank logo, navigation (Work queues, plus New application for loan officers and Credit committee for approvers) with the current page marked active, the signed-in user's name and role, and a Switch role action. Hiding navigation by role is cosmetic; the backend continues to enforce permissions.

#### Scenario: Officer sees New application
- **WHEN** a loan officer is signed in
- **THEN** the nav items are Work queues and New application

#### Scenario: Approver does not see New application
- **WHEN** an approver is signed in
- **THEN** the nav items include Work queues but not New application

#### Scenario: Current page is active
- **WHEN** the user is on `/cases/new`
- **THEN** the New application item is marked active and Work queues is not

#### Scenario: Switch role
- **WHEN** the user selects Switch role
- **THEN** the session is cleared and the sign-in page is shown


#### Scenario: Approver sees Credit committee
- **WHEN** an approver is signed in
- **THEN** the nav includes Credit committee; for a loan officer, loan operations or the ops supervisor it does not

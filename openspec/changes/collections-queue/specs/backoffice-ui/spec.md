## ADDED Requirements

### Requirement: Collections navigation
For the `COLLECTIONS` role, the sidebar SHALL show a single "Collections" item linking to `/collections`. That role sees neither "Work queues" nor "New application", and lands on `/collections` after sign-in. Hiding items is cosmetic; the API enforces access.

#### Scenario: Collections sidebar
- **WHEN** the sidebar is built for the role `COLLECTIONS`
- **THEN** it contains only "Collections", linking to `/collections`

#### Scenario: Other roles unchanged
- **WHEN** the sidebar is built for the role `LOAN_OFFICER`
- **THEN** it does not contain "Collections"

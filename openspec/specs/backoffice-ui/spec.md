# backoffice-ui Specification

## Purpose

Define the shared look and shell of the staff backoffice: WhiteBank brand theme and typography, logo, a single button component, human-readable status badges, the sidebar application shell and the branded sign-in page. These are presentation concerns only; all permissions stay enforced in the backend.

## Requirements

### Requirement: Brand theme and typography
The backoffice SHALL take its colours, logo and typography from the WhiteBank Lending design system: an ink primary colour, gold as a sparing accent (focus ring, active marker), a light slate page background, Manrope for all text and JetBrains Mono for references and codes. Component structure and styling SHALL remain shadcn's; only CSS variables are re-mapped.

#### Scenario: Primary action uses brand ink
- **WHEN** a primary button is rendered
- **THEN** it uses the `primary` token, which resolves to ink-800 (#2D2D3D), and is not the previous blue accent and not gold

#### Scenario: Focus ring uses gold accent
- **WHEN** a control receives keyboard focus
- **THEN** its focus ring uses the `ring` token, which resolves to gold-500

#### Scenario: References render in monospace
- **WHEN** an application reference, loan account number or disbursement reference is displayed
- **THEN** it is rendered through the `Mono` component, which applies the monospace font

### Requirement: WhiteBank logo
The backoffice SHALL render the WhiteBank mark from a single inline SVG component, filled with the current text colour, never gold, at a minimum of 28×16 pixels.

#### Scenario: Logo on dark ground
- **WHEN** the logo renders in the ink sidebar
- **THEN** the mark is white and shows the "Lending Ops / WhiteBank Lending" wordmark

### Requirement: Shared button component
The backoffice SHALL render every button and button-styled link through one shared shadcn Button component with the variants default, secondary, outline, ghost and destructive.

#### Scenario: Legacy button removed
- **WHEN** the source tree is checked
- **THEN** no module defines or imports the legacy `Button`, `buttonClass`, legacy `Badge` or `STATUS_STYLE`

### Requirement: Human-readable status badges
The backoffice SHALL display every application status as a badge with a plain-English label and a colour tone wherever the status is shown, and SHALL fall back to a neutral badge showing the raw value for an unknown status.

#### Scenario: Known status
- **WHEN** a case with status `PENDING_CHECKER` is shown
- **THEN** an info-toned badge reading "Pending checker" is shown instead of the raw enum

#### Scenario: Declined status
- **WHEN** a case is declined
- **THEN** a danger-toned badge reading "Declined" is shown

#### Scenario: Unknown status
- **WHEN** the API returns a status the UI does not know
- **THEN** a neutral badge shows the raw status value and the page still renders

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

### Requirement: Branded sign-in page
The sign-in page SHALL present the WhiteBank logo and product name on an ink brand panel, label the environment as simulated with synthetic data only, and show a sign-in form in a card. It SHALL be the one sign-in page for staff and customers. The backend sign-in mechanisms SHALL remain the existing staff demo login and the borrower demo sign-in.

#### Scenario: Brand and simulated label shown
- **WHEN** an unauthenticated user opens `/login`
- **THEN** the WhiteBank logo, "Lending Ops", and the text "Simulated environment · synthetic data only" are visible

#### Scenario: Credentials form shown by default
- **WHEN** the sign-in page renders
- **THEN** it shows a select reading "Choose a customer", a Sign in button and a "Sign in as employee" button, and no email, employee ID or password fields

### Requirement: Employee account picker
The sign-in form SHALL show one select whose options depend on the audience: seeded customers (initials, name, "Customer") by default, or every seeded staff member (initials, name, role) after "Sign in as employee". A customer sign-in SHALL use the borrower demo sign-in and continue in the borrower portal; an employee sign-in SHALL use the staff demo login. The backend SHALL remain the authority for every role and limit.

#### Scenario: Choose a customer
- **WHEN** a user chooses Maria Santos and presses Sign in
- **THEN** the borrower demo sign-in runs for her and she lands on the portal's "My applications"

#### Scenario: Choose an employee
- **WHEN** a user presses "Sign in as employee", chooses an account and presses Sign in
- **THEN** the staff demo login runs for that account and the user lands on `/cases`

#### Scenario: No account chosen
- **WHEN** no account is chosen
- **THEN** the Sign in button is disabled

#### Scenario: Back to credentials
- **WHEN** a user in employee mode presses "Sign in as customer"
- **THEN** the customer options return, the choice is cleared and any alert is cleared

### Requirement: Accessible sign-in states
The sign-in form SHALL be keyboard operable. While a sign-in is in progress it SHALL show a progress state and disable its controls, and it SHALL show errors only for real failures.

#### Scenario: Keyboard sign-in
- **WHEN** a user chooses an account with the keyboard and presses Enter
- **THEN** sign-in starts

#### Scenario: Pending state
- **WHEN** sign-in is in progress
- **THEN** the button shows "Signing you in…" and the select and buttons are disabled

#### Scenario: Successful redirect is not an error
- **WHEN** sign-in succeeds and the server action redirects
- **THEN** no error alert is shown

#### Scenario: Server unreachable
- **WHEN** the sign-in call fails for a reason other than a redirect
- **THEN** a danger-styled alert says the server couldn't be reached and the form is enabled again

### Requirement: Collections navigation
For the `COLLECTIONS` role, the sidebar SHALL show a single "Collections" item linking to `/collections`. That role sees neither "Work queues" nor "New application", and lands on `/collections` after sign-in. Hiding items is cosmetic; the API enforces access.

#### Scenario: Collections sidebar
- **WHEN** the sidebar is built for the role `COLLECTIONS`
- **THEN** it contains only "Collections", linking to `/collections`

#### Scenario: Other roles unchanged
- **WHEN** the sidebar is built for the role `LOAN_OFFICER`
- **THEN** it does not contain "Collections"

### Requirement: Landing page by role
After sign-in, and when the root path is opened, the backoffice SHALL send the tenant administrator to `/admin/integrations` and every other role to `/cases`.

#### Scenario: Leo lands on Integrations
- **WHEN** Leo signs in with `WB-1009` and the demo password
- **THEN** he lands on `/admin/integrations`

#### Scenario: Others land on work queues
- **WHEN** Rina signs in
- **THEN** she lands on `/cases`

#### Scenario: Root path
- **WHEN** a signed-in tenant administrator opens `/`
- **THEN** he is sent to `/admin/integrations`

### Requirement: Compliance navigation
For the Compliance role the sidebar SHALL show Work queues and a Compliance group with AML escalations, and no New application, Email and file intake, Credit committee or Configuration. Hiding is cosmetic; the backend enforces permissions.

#### Scenario: Diane's nav
- **WHEN** Diane is signed in
- **THEN** the nav shows Work queues and a Compliance group with AML escalations, and nothing else

#### Scenario: AML escalations is active
- **WHEN** Diane is on `/compliance/aml-escalations`
- **THEN** the AML escalations item is marked active

#### Scenario: Others have no Compliance group
- **WHEN** any other role is signed in
- **THEN** there is no Compliance group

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

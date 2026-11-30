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

### Requirement: Branded sign-in page
The sign-in page SHALL present the WhiteBank logo and product name on an ink brand panel, label the environment as simulated with synthetic data only, and show a sign-in form in a card. The backend sign-in mechanism SHALL remain the existing demo login.

#### Scenario: Brand and simulated label shown
- **WHEN** an unauthenticated user opens `/login`
- **THEN** the WhiteBank logo, "Lending Ops", and the text "Simulated environment · synthetic data only" are visible

#### Scenario: Credentials form shown by default
- **WHEN** the sign-in page renders
- **THEN** it shows labelled "Email or employee ID" and "Password" fields and a Sign in button, and does not list the demo accounts

### Requirement: Simulated credential sign-in
The sign-in form SHALL accept a seeded staff member's employee ID or email (case-insensitive, surrounding whitespace ignored) with the shared demo password, and then sign in through the existing demo login. This check SHALL only gate the form; the backend SHALL remain the authority for every role and limit.

#### Scenario: Valid credentials
- **WHEN** a user enters `WB-1002` (or `rina.aquino@whitebank.example`) and the password `whitebank-demo` and presses Sign in
- **THEN** the demo login runs for that staff member and the user lands on `/cases`

#### Scenario: Wrong credentials
- **WHEN** the identifier is unknown or the password is wrong
- **THEN** a danger-styled alert says the details didn't match and the form is enabled again

### Requirement: Employee account picker
The sign-in form SHALL offer a "Sign in as employee" mode that replaces the credential fields with a select listing every seeded staff member with their initials, name and role, and SHALL sign in as the chosen account.

#### Scenario: Choose an employee
- **WHEN** a user presses "Sign in as employee", chooses an account and presses Sign in
- **THEN** the demo login runs for that account

#### Scenario: No account chosen
- **WHEN** employee mode is open and no account is chosen
- **THEN** the Sign in button is disabled

#### Scenario: Back to credentials
- **WHEN** a user presses "Use email or employee ID"
- **THEN** the credential fields return and any alert is cleared

### Requirement: Accessible sign-in states
The sign-in form SHALL be keyboard operable. While a sign-in is in progress it SHALL show a progress state and disable its controls, and it SHALL show errors only for real failures.

#### Scenario: Keyboard sign-in
- **WHEN** a user fills the fields and presses Enter
- **THEN** sign-in starts

#### Scenario: Pending state
- **WHEN** sign-in is in progress
- **THEN** the button shows "Signing you in…" and the fields and buttons are disabled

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

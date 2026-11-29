# backoffice-ui Specification

## Purpose

Define the shared look and shell of the staff backoffice: WhiteBank brand theme and typography, logo, a single button component, human-readable status badges and the sidebar application shell. These are presentation concerns only; all permissions stay enforced in the backend.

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
Every authenticated backoffice page SHALL be wrapped in a sidebar shell that shows the WhiteBank logo, navigation (Cases, plus New application for loan officers) with the current page marked active, the signed-in user's name and role, and a Switch role action. Hiding navigation by role is cosmetic; the backend continues to enforce permissions.

#### Scenario: Officer sees New application
- **WHEN** a loan officer is signed in
- **THEN** the nav items are Cases and New application

#### Scenario: Approver does not see New application
- **WHEN** an approver is signed in
- **THEN** the nav items include Cases but not New application

#### Scenario: Current page is active
- **WHEN** the user is on `/cases/new`
- **THEN** the New application item is marked active and Cases is not

#### Scenario: Switch role
- **WHEN** the user selects Switch role
- **THEN** the session is cleared and the sign-in page is shown

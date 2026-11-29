## ADDED Requirements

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

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: Simulated credential sign-in
**Reason**: The single sign-in page uses account selects for customers and staff; typed email/employee ID and password were dropped.
**Migration**: Choose the employee from the "Sign in as employee" select.

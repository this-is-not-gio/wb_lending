## ADDED Requirements

### Requirement: Branded sign-in page
The sign-in page SHALL present the WhiteBank logo and product name on an ink brand panel, label the environment as simulated with synthetic data only, and list every seeded demo persona as a selectable card. The sign-in mechanism SHALL remain the existing demo login.

#### Scenario: Brand and simulated label shown
- **WHEN** an unauthenticated user opens `/login`
- **THEN** the WhiteBank logo, "Lending Ops", and the text "Simulated environment · synthetic data only" are visible

#### Scenario: All personas listed
- **WHEN** the sign-in page renders
- **THEN** one card is shown for each seeded staff member, with their initials, name, role label and blurb

#### Scenario: Approver limit shown
- **WHEN** the approver's card renders
- **THEN** it shows the authority limit "₱1,000,000" and the grades "A–C"

### Requirement: Accessible persona sign-in
Each persona card SHALL be a keyboard-operable button with a visible focus ring. While a sign-in is in progress, the selected card SHALL show a progress state and the other cards SHALL be disabled.

#### Scenario: Keyboard sign-in
- **WHEN** a user tabs to a persona card and presses Enter
- **THEN** sign-in starts for that persona

#### Scenario: Pending state
- **WHEN** sign-in is in progress for one persona
- **THEN** that card shows "Signing in…" and every other card is disabled

#### Scenario: Sign-in error
- **WHEN** the demo login fails
- **THEN** a danger-styled alert shows the problem title and detail, and the cards are enabled again

#### Scenario: Expired session notice
- **WHEN** the page is opened with `?expired=1`
- **THEN** an info notice says the session ended and asks the user to choose a persona again

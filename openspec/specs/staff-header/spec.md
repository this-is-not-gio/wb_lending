# staff-header Specification

## Purpose

The persistent top bar of the staff console: lets staff collapse the sidebar, see where they are, jump to an application by search, and see which bank they are working in.

## Requirements

### Requirement: Header on every signed-in screen
The system SHALL render one site header at the top of the page area on every signed-in staff screen, above the page content, and SHALL keep it visible while the page scrolls. The sign-in screen SHALL NOT show it.

#### Scenario: Header present and sticky
- **GIVEN** a signed-in staff user on the case list
- **WHEN** they scroll the page down
- **THEN** the header remains visible at the top of the page area

#### Scenario: No header before sign-in
- **WHEN** an unauthenticated visitor opens the sign-in page
- **THEN** no site header is shown

### Requirement: Header contents and exclusions
The header SHALL contain, in this order from the left, a sidebar trigger, a breadcrumb, a centered search bar and the bank identity. It SHALL NOT contain an environment badge (such as PROD), an account or role switcher, or a simulation button.

#### Scenario: Included elements
- **WHEN** the header renders on a wide screen
- **THEN** it shows the sidebar trigger, breadcrumb, search bar and bank identity and nothing else

#### Scenario: Excluded prototype elements
- **WHEN** the header renders
- **THEN** there is no environment badge, no account/role switcher and no "Run simulation" button

### Requirement: Sidebar trigger
The header SHALL show a sidebar trigger button at its left edge. Activating it SHALL collapse the sidebar when it is open and expand it when it is closed. On narrow screens (below 860 px) the sidebar is an off-canvas drawer and the trigger opens and closes the drawer. The trigger SHALL have an accessible name ("Toggle navigation") and be operable by keyboard.

#### Scenario: Collapse and expand on desktop
- **GIVEN** the sidebar is open on a wide screen
- **WHEN** the user activates the trigger twice
- **THEN** the sidebar collapses, then expands again

#### Scenario: Drawer on a narrow screen
- **GIVEN** a viewport narrower than 860 px
- **WHEN** the user activates the trigger
- **THEN** the sidebar opens as a drawer over the page with a dimmed backdrop

#### Scenario: Keyboard operation
- **WHEN** the trigger has focus and the user presses Enter or Space
- **THEN** it toggles the sidebar and shows a visible focus ring

### Requirement: Breadcrumb
The header SHALL show a breadcrumb for the current screen, with `/` separators. A list screen shows `Group / Page`. A detail screen shows `Group / Parent page / Detail id`, where the parent page is a link back to the list and the last item is the current page, bolded and marked `aria-current="page"`. Labels SHALL come from a single route registry so adding a screen means adding one entry. An unknown route SHALL render no breadcrumb rather than an error.

| Route | Breadcrumb |
|---|---|
| `/cases` | Applications / All applications |
| `/cases/new` | Applications / New application |
| `/cases/{id}` | Applications / All applications / {application reference} |

#### Scenario: List screen
- **WHEN** a user opens `/cases`
- **THEN** the breadcrumb reads "Applications / All applications" with "All applications" as the current page

#### Scenario: Detail screen
- **GIVEN** an application with reference `LN-000123`
- **WHEN** a user opens its case page
- **THEN** the breadcrumb reads "Applications / All applications / LN-000123", "All applications" links to `/cases`, and "LN-000123" is the current page

#### Scenario: Unknown route
- **WHEN** a screen has no registry entry
- **THEN** the header renders without a breadcrumb and the page still loads

#### Scenario: Narrow screens
- **GIVEN** a viewport narrower than 860 px
- **WHEN** the header renders
- **THEN** the breadcrumb is hidden

### Requirement: Centered search bar
The header SHALL show a search input centered horizontally in the header, independent of the widths of the left and right groups, at most 360 px wide, with a search icon inside its left edge and the placeholder "Search applications or references". The input SHALL have an accessible name ("Search").

#### Scenario: Centered placement
- **GIVEN** a wide viewport
- **WHEN** the header renders
- **THEN** the horizontal center of the search input equals the horizontal center of the header, within 1 px

#### Scenario: Hidden on very small screens
- **GIVEN** a viewport narrower than 520 px
- **WHEN** the header renders
- **THEN** the search bar is not shown

### Requirement: Search finds applications
While the user types, the search SHALL show up to 5 matching applications in a dropdown under the input, each with applicant name, product name and reference. A match is a case-insensitive substring of the applicant's full name or the application reference. Choosing a result (click or Enter on a highlighted row) SHALL open that case and clear the search. When nothing matches the dropdown SHALL say "No matches". Pressing Escape or clicking elsewhere SHALL close the dropdown. An empty or whitespace-only query SHALL show no dropdown. Requests SHALL be debounced (about 250 ms) and outdated responses discarded.

#### Scenario: Match by applicant name
- **GIVEN** an application for applicant "Maria Santos"
- **WHEN** the user types "mari"
- **THEN** the dropdown lists that application with "Maria Santos", its product and its reference

#### Scenario: Match by reference
- **GIVEN** an application with reference `LN-000123`
- **WHEN** the user types "000123"
- **THEN** that application is listed

#### Scenario: Open a result
- **WHEN** the user clicks a result
- **THEN** the browser navigates to that case page and the search input is cleared

#### Scenario: No matches
- **WHEN** the user types "zzzz"
- **THEN** the dropdown shows "No matches"

#### Scenario: Result cap
- **GIVEN** more than 5 applications match
- **WHEN** the user types the query
- **THEN** exactly 5 results are shown, newest first

#### Scenario: Dismiss
- **GIVEN** the dropdown is open
- **WHEN** the user presses Escape
- **THEN** the dropdown closes and the typed text stays

#### Scenario: Keyboard selection
- **GIVEN** the dropdown is open with results
- **WHEN** the user presses ArrowDown then Enter
- **THEN** the first result opens

### Requirement: Search is enforced by the backend
`GET /applications` SHALL accept an optional `q` parameter (string, 1–100 characters after trimming) and return only applications matching it, ordered newest first, and accept an optional `limit` (integer 1–50) that caps the number of results; without `limit` the list behaves as before. The endpoint SHALL keep requiring a valid token and the same role permissions as the plain list; the UI never filters results client-side. `q` SHALL be treated as a literal string: `%`, `_` and quotes carry no special meaning. An invalid `q` SHALL be rejected with 400 problem details.

#### Scenario: Filter by q
- **GIVEN** applications for "Maria Santos" and "Joel Reyes"
- **WHEN** an authenticated user requests `GET /applications?q=santos`
- **THEN** only Maria Santos's application is returned

#### Scenario: Wildcards are literal
- **WHEN** an authenticated user requests `GET /applications?q=%25`
- **THEN** no application is returned unless its name or reference contains a literal `%`

#### Scenario: Unauthenticated search
- **WHEN** a request to `GET /applications?q=maria` carries no valid token
- **THEN** the system responds 401 with a problem-details body

#### Scenario: Overlong query
- **WHEN** `q` is longer than 100 characters
- **THEN** the system responds 400 with a problem-details body

### Requirement: Bank identity
The header SHALL show the bank identity at its right edge: a square initials badge followed by the bank name. The bank name comes from configuration (default "Kalinaw Bank", synthetic). The badge text is the uppercase first letter of the first two words of the name ("Kalinaw Bank" → "KB"; a one-word name uses its first two letters). The badge SHALL be aria-hidden and the name SHALL be real text. Below 1100 px the whole bank identity SHALL be hidden.

#### Scenario: Initials from name
- **GIVEN** the configured bank name "Kalinaw Bank"
- **WHEN** the header renders on a wide screen
- **THEN** the badge shows "KB" next to the text "Kalinaw Bank"

#### Scenario: One-word name
- **GIVEN** the configured bank name "Kalinaw"
- **WHEN** the header renders
- **THEN** the badge shows "KA"

#### Scenario: Hidden on medium screens
- **GIVEN** a viewport narrower than 1100 px
- **WHEN** the header renders
- **THEN** the bank identity is not shown

### Requirement: Sign-out remains available
Removing user details from the header SHALL NOT remove the ability to sign out. The signed-in user's name, role label and a control that ends the session SHALL be reachable from the sidebar footer (the ui-foundation sidebar's log-out button).

#### Scenario: Sign out from the sidebar
- **GIVEN** a signed-in user with the sidebar open
- **WHEN** they activate the log-out control in the sidebar footer
- **THEN** the session ends and they return to the sign-in page

### Requirement: Visual consistency and accessibility
The header SHALL follow the prototype's look (exact sizes, colors and tokens are in `design.md`), SHALL meet WCAG AA text contrast, and SHALL show a visible focus ring on every interactive element.

#### Scenario: Badge is distinct
- **WHEN** the header renders
- **THEN** the initials badge is a filled square with legible contrast against its background

#### Scenario: Focus ring
- **WHEN** the user tabs through trigger, breadcrumb link and search input
- **THEN** each shows the focus ring in turn

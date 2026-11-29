## Why
The sign-in page is the first screen in the Demo Day video. Today it is an unbranded list of buttons with a blue label and an amber banner. It should open the demo with the WhiteBank identity and feel like a real staff sign-in, while staying honest that this is simulated access.

## What Changes
- Redesign `/login` on top of `ui-foundation`. It reuses only its brand tokens, logo, typography and shadcn components; no design-system component CSS.
- **Split layout:**
  - Left, an ink brand panel: the WhiteBank logo lockup, the product line "Lending Ops", a one-line purpose statement, and a "Simulated environment · synthetic data only" label.
  - Right, on the slate page: a heading "Welcome back", a description, and the sign-in form in a card.
  - Below 860px the panels stack, and the brand panel shrinks to a header strip.
- **Credentials form:** "Email or employee ID" and "Password" fields with a Sign in button. The seeded staff have employee IDs WB-1001 to WB-1004 and matching `@whitebank.example` emails; all share the simulated password `whitebank-demo`. A server action checks them and then calls the existing demo login with the matched staff id. This gates the form only; the backend still enforces every role and limit.
- **Employee mode:** a "Sign in as employee" button swaps the fields for a shadcn Select of the four seeded accounts, each with an initials avatar, name and role. Choosing one and pressing Sign in uses the existing demo login. A "Use email or employee ID" button switches back.
- **States:** while signing in, the button shows a spinner and "Signing you in…" and the form is disabled. Wrong credentials and API problems show the existing problem-details alert, restyled with the danger tokens. A successful sign-in (which redirects) never shows an error.
- **Copy** follows the design system voice: sentence case, plain, no "Submit".

No change to the backend: `POST /auth/demo-login` stays as it is. The expired-session notice is dropped.

## Capabilities
### New Capabilities
_None._

### Modified Capabilities
- `backoffice-ui`: adds the branded sign-in page requirements. This builds on the capability introduced by `ui-foundation`.

## Impact
- `apps/backoffice/src/app/login/page.tsx` is rewritten; `picker.tsx` is replaced by `login-form.tsx`.
- `app/actions.ts` gains `signInWithCredentials`.
- `lib/config.ts` `DEMO_STAFF` gains display and credential fields: employee ID, email, blurb, and a display-only limit label for the approver.
- New pure helpers `lib/credentials.ts` and `lib/personas.ts`, with tests.
- Depends on `ui-foundation` (Logo, Card, Avatar, Select, Input, Button, tokens).

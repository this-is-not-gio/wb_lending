## Why
The sign-in page is the first screen in the Demo Day video. Today it is an unbranded list of buttons with a blue label and an amber banner. It should open the demo with the WhiteBank identity and make clear who each demo persona is and what they can do, while staying honest that this is simulated access.

## What Changes
- Redesign `/login` on top of `ui-foundation`. It reuses only its brand tokens, logo, typography and shadcn components; no design-system component CSS.
- **Split layout:**
  - Left, an ink brand panel: the WhiteBank logo lockup, the product line "Lending Ops", a one-line purpose statement, and a "Simulated environment · synthetic data only" label.
  - Right, on the slate page: a heading "Sign in to the staff console", a description, and the persona picker.
  - Below 860px the panels stack, and the brand panel shrinks to a header strip.
- **Persona cards** (shadcn Card, one per seeded staff member). Each card shows:
  - an initials avatar;
  - the name;
  - a role badge;
  - a one-line blurb;
  - for the approver, the authority limit in Mono (for example "Limit ₱1,000,000 · grades A–C").

  The whole card is the button; it is keyboard reachable with the gold focus ring. While signing in, the selected card shows a spinner and "Signing in…", and the others are disabled.
- **Notices:**
  - an expired-session notice (`?expired=1`) as an info callout;
  - sign-in errors shown with the existing problem-details alert, restyled with the danger tokens.
- **Copy** follows the design system voice: sentence case, plain, no "Submit".

No change to the sign-in mechanism: `signIn(userId)` → `POST /auth/demo-login` stays as it is. No backend change.

## Capabilities
### New Capabilities
_None._

### Modified Capabilities
- `backoffice-ui`: adds the branded sign-in page requirements. This builds on the capability introduced by `ui-foundation`, which must merge first.

## Impact
- `apps/backoffice/src/app/login/page.tsx` and `picker.tsx` are rewritten.
- `lib/config.ts` `DEMO_STAFF` gains display-only fields where missing: initials, and the limit label for the approver.
- New pure helper `lib/personas.ts` with tests.
- Depends on `ui-foundation` (Logo, Card, Badge, Avatar, tokens).

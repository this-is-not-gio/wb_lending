## Context
`/login` before this change:
- `page.tsx` was a server component that read `?expired`.
- `picker.tsx` was a client component that mapped `DEMO_STAFF` to buttons and called the `signIn` server action, showing `ProblemAlert` on error.

`ui-foundation` provides the brand tokens (ink primary, gold ring, slate page), Manrope/JetBrains Mono, the `Logo` component, and the shadcn Card, Avatar, Select, Input and Button.

The API has no passwords: `POST /auth/demo-login` takes a staff id.

## Goals / Non-Goals
**Goals:**
- A branded, video-ready first screen that looks like a real staff sign-in.
- A quick way to pick any seeded employee for the demo.
- Accessible keyboard sign-in.
- Unchanged backend auth.

**Non-Goals:**
- Real authentication: no password storage, hashing or backend credential check.
- Tenant selection.
- Dark mode.
- An expired-session notice.

## Decisions
1. **Layout:**
   - The page is a CSS grid with a `minmax(320px, 5fr)` ink brand panel and a `7fr` content area.
   - Below 860px it becomes one column, and the brand panel becomes a compact header strip with the logo.
   - It uses Tailwind utilities plus theme tokens only (`bg-sidebar`, `text-sidebar-foreground`, `bg-background`).
2. **Brand panel content:**
   - the `Logo` with wordmark at a larger size, white on ink;
   - the line "Loan origination, decisioning and booking for WhiteBank staff." (hidden on the narrow header strip);
   - at the bottom, a label "Simulated environment · synthetic data only", using the `info` tokens on a translucent ground.
   - No illustrations and no gradients.
3. **Simulated credentials, checked in the backoffice.**
   - `DEMO_STAFF` in `config.ts` carries each person's `employeeId` (WB-1001…WB-1004) and `email` (`@whitebank.example`).
   - `lib/credentials.ts` exports `DEMO_PASSWORD = 'whitebank-demo'` and `findStaffByCredentials(identifier, password)`: the identifier is trimmed and matched case-insensitively against email or employee ID.
   - The `signInWithCredentials` server action returns a 401-style problem ("That didn't match") when nothing matches, otherwise calls `signIn(staff.id)`, which is the unchanged demo-login flow.
   - This is a form gate for the demo only. Every role, permission and limit is still enforced by the API.
4. **Employee mode is a Select, not cards.**
   - A secondary "Sign in as employee" button toggles the form to a shadcn `Select` of `DEMO_STAFF`; each item shows an initials Avatar, the name and the role label from `personaView`.
   - Sign in is disabled until an account is chosen. "Use email or employee ID" toggles back and clears any alert.
   - `lib/personas.ts` `personaView(staff) → { initials, roleLabel, blurb, limitLabel? }` stays as the display helper. The approver's `limitLabel` is display-only data; it is not currently rendered in the Select.
5. **Pending and errors:**
   - While pending, the Sign in button shows a `Loader2` icon (lucide, strokeWidth 1.8) and "Signing you in…", inputs and buttons are disabled, and `aria-busy` is set on the form.
   - A returned problem renders `ProblemAlert` with danger tokens (`bg-danger-bg text-danger`) and re-enables the form.
   - A successful server action redirects, which Next surfaces as a rejected promise with a `NEXT_REDIRECT` digest. The form treats that as success and stays pending; only other throws show "We couldn't reach the server".
6. **Copy:** sentence case. Heading "Welcome back". Description "Sign in to review, approve and book loans. What you can do depends on your role."

## Risks / Trade-offs
- The shared password is in client-visible demo copy and in the backoffice code. → Acceptable: synthetic data only, and the API does not trust it; documented as an assumption.
- `ui-foundation` must merge first. → Merged in PR #9.

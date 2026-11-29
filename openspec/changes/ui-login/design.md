## Context
`/login` today:
- `page.tsx` is a server component that reads `?expired`.
- `picker.tsx` is a client component that maps `DEMO_STAFF` to buttons and calls the `signIn` server action, showing `ProblemAlert` on error.

`ui-foundation` provides the brand tokens (ink primary, gold ring, slate page), Manrope/JetBrains Mono, the `Logo` component, and the shadcn Card, Badge, Avatar and Button.

## Goals / Non-Goals
**Goals:**
- A branded, video-ready first screen.
- Clear personas.
- Accessible keyboard sign-in.
- Unchanged auth flow.

**Non-Goals:**
- Real authentication or a password form.
- Tenant selection.
- Dark mode.

## Decisions
1. **Layout:**
   - The page is a CSS grid with a `minmax(320px, 5fr)` ink brand panel and a `7fr` content area.
   - Below 860px it becomes one column, and the brand panel becomes a compact header strip with the logo.
   - It uses Tailwind utilities plus theme tokens only (`bg-sidebar`, `text-sidebar-foreground`, `bg-background`).
2. **Brand panel content:**
   - the `Logo` with wordmark at a larger size (mark 56×32), white on ink;
   - the line "Loan origination, decisioning and booking for WhiteBank staff.";
   - at the bottom, a blue-tinted label "Simulated environment · synthetic data only", using the `info` tokens on a translucent ground.
   - No illustrations and no gradients.
3. **Personas are derived data.**
   - `lib/personas.ts` exports `personaView(staff) → { initials, roleLabel, blurb, limitLabel? }`.
   - `limitLabel` comes from the seeded authority (approver: ₱1,000,000, grades A–C). It is formatted with the existing money helper in whole pesos and shown in `Mono`.
   - Display data lives in `config.ts` next to `DEMO_STAFF`, so the UI never needs an API call before sign-in.
4. **The card is a real `<button>`.**
   - It is wrapped in shadcn `Card` styling (`asChild` pattern or Card classes on the button), so it is natively focusable and works with Enter and Space.
   - The focus ring is the `ring` token (gold).
   - While pending, the selected card shows a `Loader2` icon (lucide, strokeWidth 1.8) and "Signing in…", the other cards get `disabled`, and `aria-busy` is set on the grid.
5. **Notices:**
   - Expired session: an info callout ("Your session ended. Choose a persona to sign in again.").
   - Error: `ProblemAlert` gets danger tokens (`bg-danger-bg text-danger`), with its title and detail kept.
6. **Copy:** sentence case. Heading "Sign in to the staff console". Description "Choose a demo persona. Each one has the permissions of that role, enforced by the server."

## Risks / Trade-offs
- `ui-foundation` must merge first, or this branch must be stacked on it. → Build from `feat/ui-foundation` if it is not yet merged, and rebase after.

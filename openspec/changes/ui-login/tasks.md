## 1. Persona data
- [ ] 1.1 Add a display-only `limitLabel` to the approver entry in `DEMO_STAFF` (`src/lib/config.ts`), marked with a comment that the backend seed is the authority; add a line to `docs/CONTEXT.md` → Assumptions saying the login card's limit is display-only
- [ ] 1.2 Add `src/lib/personas.ts` `personaView(staff)` → `{ initials, roleLabel, blurb, limitLabel? }`, passing `limitLabel` through
- [ ] 1.3 Add `src/lib/personas.test.ts` with these cases:
  - every `DEMO_STAFF` entry yields initials, a role label and a blurb;
  - the approver's `limitLabel` contains "₱1,000,000" and "A–C";
  - non-approvers have no limit label.

## 2. Page
- [ ] 2.1 Rewrite `src/app/login/page.tsx` as the split layout (design decision 1):
  - the brand panel with `Logo` and wordmark, the purpose line and the "Simulated environment · synthetic data only" label;
  - the content area with the heading, the description, the expired-session info notice (`?expired`) and the picker.
- [ ] 2.2 Rewrite `src/app/login/picker.tsx`:
  - persona cards as `<button>` elements with Card styling, Avatar initials, a role Badge and the blurb;
  - the limit in `Mono` for the approver;
  - pending state with Loader2 and "Signing in…", other cards disabled, `aria-busy` on the grid;
  - errors shown with a danger-styled `ProblemAlert`, and the cards re-enabled.
- [ ] 2.3 Restyle `ProblemAlert` in `legacy.tsx` with danger tokens; its API is unchanged

## 3. Tests
- [ ] 3.1 Add `src/app/login/page.test.tsx`: mock `@/app/actions`; since `LoginPage` is an async server component, call `await LoginPage({ searchParams: Promise.resolve({ expired: '1' }) })` (and without `expired`) and render the result with `react-dom/server`. Assert: the logo SVG, "Lending Ops" and the simulated label are present; one card per `DEMO_STAFF`; the expired notice appears only with `expired`
- [ ] 3.2 Add `src/app/login/picker.test.tsx` with `// @vitest-environment jsdom` at the top, using @testing-library/react (installed by ui-foundation task 1.4) and `@/app/actions` mocked:
  - persona cards are `<button>` elements, so they are keyboard operable;
  - while pending, the selected card shows "Signing in…" and the others are disabled;
  - a returned problem renders the alert and re-enables the cards.

## 4. Verify
- [ ] 4.1 Check that `pnpm --filter @wb-lending/backoffice test` and `build` both pass
- [ ] 4.2 Manual, at desktop width and at 800px:
  - tab through the cards and check the gold focus ring;
  - press Enter on each of the four personas and check you land on `/cases` with the right role in the sidebar;
  - check that `/login?expired=1` shows the notice;
  - stop the API and try to sign in: the error alert appears and the cards re-enable.

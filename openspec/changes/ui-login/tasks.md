## 1. Staff data
- [x] 1.1 Add display and credential fields to `DEMO_STAFF` (`src/lib/config.ts`): `employeeId` (WB-1001…WB-1004), `email` (`@whitebank.example`), `blurb`, and a display-only `limitLabel` on the approver, marked with a comment that the backend seed is the authority; add lines to `docs/CONTEXT.md` → Assumptions saying the limit label is display-only and the demo password only gates the form
- [x] 1.2 Add `src/lib/personas.ts` `personaView(staff)` → `{ initials, roleLabel, blurb, limitLabel? }`, passing `limitLabel` through
- [x] 1.3 Add `src/lib/personas.test.ts`: every entry yields initials, role label and blurb; the approver's `limitLabel` contains "₱1,000,000" and "A–C"; non-approvers have none
- [x] 1.4 Add `src/lib/credentials.ts` (`DEMO_PASSWORD`, `findStaffByCredentials`) and `credentials.test.ts`: matches every staff member by employee ID and by email; ignores case and whitespace; rejects a wrong or empty password and an unknown or empty identifier; employee IDs and emails are unique

## 2. Page
- [x] 2.1 Rewrite `src/app/login/page.tsx` as the split layout (design decisions 1, 2, 6): brand panel with `Logo`, purpose line and simulated label; content area with "Welcome back", the description and `LoginForm`
- [x] 2.2 Add `signInWithCredentials` to `src/app/actions.ts`: return a 401 problem when credentials don't match, otherwise call `signIn(staff.id)`
- [x] 2.3 Replace `picker.tsx` with `src/app/login/login-form.tsx` (design decisions 4, 5): credential fields, "Sign in as employee" Select mode with avatar, name and role, pending state, danger `ProblemAlert`, and `NEXT_REDIRECT` treated as success
- [x] 2.4 Restyle `ProblemAlert` in `legacy.tsx` with danger tokens; its API is unchanged

## 3. Tests
- [x] 3.1 `src/app/login/page.test.tsx`: logo, "Lending Ops" and simulated label present; credentials form rendered in a card; no demo accounts listed; no callout above the form
- [x] 3.2 `src/app/login/login-form.test.tsx` (jsdom, `@/app/actions` mocked): labelled fields and submit; Enter submits the typed credentials; employee mode Select signs in as the chosen account; switching back; pending state disables the form; a redirect rejection shows no error; another failure shows the generic alert; a returned problem shows the danger alert and re-enables the form

## 4. Verify
- [x] 4.1 Check that `pnpm --filter @wb-lending/backoffice test` and `build` both pass
- [x] 4.2 Manual, at desktop width and at 800px:
  - sign in with each of WB-1001…WB-1004 and `whitebank-demo`, and check you land on `/cases` with the right role in the sidebar;
  - try a wrong password and check the alert;
  - use "Sign in as employee", pick each account, and check the Select shows avatar, name and role;
  - stop the API and try to sign in: the error alert appears and the form re-enables.

## 1. Setup
- [ ] 1.1 In `apps/backoffice`, run shadcn init: Tailwind v4, new-york, CSS variables, aliases `@/components` and `@/lib/utils`. Commit `components.json` and `src/lib/utils.ts`
- [ ] 1.2 Add the components button, badge, card, sidebar, separator, tooltip, sheet, skeleton and avatar. Do not restyle their internals
- [ ] 1.4 Test setup: widen `vitest.config.ts` include to `src/**/*.test.{ts,tsx}`, keep the default env `node`, set esbuild `jsx: 'automatic'` so TSX compiles despite Next's `jsx: preserve`; add devDeps `jsdom`, `@testing-library/react`, `@testing-library/user-event`. Files needing a DOM declare `// @vitest-environment jsdom` at the top. Confirm a trivial `.test.tsx` runs (fails when broken).
- [ ] 1.3 Rename `src/components/ui.tsx` to `src/components/legacy.tsx` and update the imports

## 2. Brand tokens, fonts, logo
- [ ] 2.1 Rewrite `src/app/globals.css` with the variable map in design decision 2: status colours via `@theme inline`, and remove `--color-accent-*`
- [ ] 2.2 Load Manrope and JetBrains Mono with `next/font/google` as `--font-sans` and `--font-mono` in `src/app/layout.tsx`. If the build is offline, fall back to `next/font/local` with the font files committed
- [ ] 2.3 Add `src/components/brand/logo.tsx`: the inline mark SVG copied exactly from the design system, `currentColor`, plus an optional wordmark. Add `src/app/icon.svg` (white mark on an ink square)
- [ ] 2.4 Add `src/components/typography.tsx` with `PageHeader` (title, description, actions) and `Mono`
- [ ] 2.5 Add `src/lib/theme.test.ts`: read `globals.css` and assert `--primary` is #2D2D3D and `--ring` is #D88728. This covers the brand-ink and gold-focus Scenarios
- [ ] 2.7 Add `src/components/typography.test.tsx`: render `<Mono>LN-00007</Mono>` and assert it applies the `font-mono` class (covers "References render in monospace"); 5.6 uses `Mono` for every reference
- [ ] 2.6 Add `src/components/brand/logo.test.tsx`: render (react-dom/server) and assert the SVG has viewBox `0 0 83 47`, `fill="currentColor"` and the wordmark text when `withWordmark` is set

## 3. Button
- [ ] 3.1 Migrate every legacy Button/buttonClass use to `@/components/ui/button` in `cases/layout.tsx`, `cases/page.tsx` (Link with `asChild`), `cases/error.tsx`, `cases/new/form.tsx`, `cases/[id]/review-panel.tsx` and `cases/[id]/booking-panel.tsx`. Map primary→default, outline→outline, ghost→ghost
- [ ] 3.2 Delete `Button`, `buttonClass`, `Badge` and `STATUS_STYLE` from `legacy.tsx`
- [ ] 3.3 Add `src/legacy-guard.test.ts`: scan `src/**/*.tsx?` and fail on any `buttonClass`, `STATUS_STYLE`, or import of `Button`/`Badge` from `@/components/legacy`. This is the automated check for "Legacy button removed"

## 4. Status badge
- [ ] 4.1 Confirm in `apps/api` which status strings are emitted (including whether `BOOKED` exists). Then add `src/lib/status.ts` with `statusMeta()` over `STATUSES` (+`BOOKED` if emitted) and the unknown→neutral fallback
- [ ] 4.2 Add `src/lib/status.test.ts`: every entry of `STATUSES` has a label and tone, `PENDING_CHECKER` maps to info "Pending checker", `DECLINED` maps to danger "Declined", and an unknown status maps to neutral with the raw value
- [ ] 4.3 Add `src/components/status-badge.tsx` and use it in the case list, the case detail header, and the Facts "Status" row in `cases/[id]/page.tsx` (replacing the raw `a.status`)

## 5. Sidebar shell
- [ ] 5.1 Add `src/lib/nav.ts` with `navItems(role)` and `isActive(href, pathname)`
- [ ] 5.2 Add `src/lib/nav.test.ts`: the officer gets Cases and New application; the approver, maker and checker get Cases only; `/cases/new` makes New application active and not Cases; `/cases/abc` makes Cases active
- [ ] 5.3 Add the client component `src/components/app-sidebar.tsx`:
  - the Logo with wordmark;
  - the items from `navItems`, with active state from `usePathname` + `isActive`;
  - a footer with name and role, and Switch role as `<form action={signOut}>`.
- [ ] 5.4 Add `src/components/app-sidebar.test.tsx` (`// @vitest-environment jsdom`): mock `next/navigation` (`usePathname` → `/cases`) and `@/app/actions` (`signOut` spy), stub `window.matchMedia`, render inside `SidebarProvider`; assert the Switch role button submits the form wired to `signOut` and the officer sees both nav items. Covers "Switch role" alongside manual 6.3
- [ ] 5.5 Rewrite `src/app/cases/layout.tsx` to render `SidebarProvider` + `AppSidebar` + `SidebarInset`, keeping `getMe()`. Remove the old header
- [ ] 5.6 Use `PageHeader` on the case list, new application and case detail pages, with references, loan account numbers and disbursement references in `Mono`

## 6. Docs and verify
- [ ] 6.1 Add an entry to `docs/AI_LOG.md`: shared UI components kept app-local in `apps/backoffice` rather than `packages/ui` (single React app, shadcn convention). Revisit when a second app needs them
- [ ] 6.2 Check that `pnpm --filter @wb-lending/backoffice test` and `build` both pass
- [ ] 6.3 Manual: sign in as each of the four roles and check:
  - the sidebar items, and the active marker on the current page;
  - primary buttons are ink and the focus ring is gold;
  - status badges on the list, the detail header and the Facts row;
  - references are in mono;
  - Switch role returns to sign-in;
  - the F1 flow (create → approve → book) still works.

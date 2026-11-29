# Design

## Context

Source of truth for look and behavior: the prototype "WhiteBank Lending Prototype" (`<header class="top">` in its `render()`, Work queues screen). The prototype is a single hand-written HTML file; this change recreates only its header in `apps/backoffice` (Next.js 16, Tailwind 4, shadcn/ui). The current `cases/layout.tsx` header is a placeholder.

Prototype header, for reference:

| Prototype element | Decision |
|---|---|
| `.menu` hamburger (shown <860 px only) | **Keep** as shadcn `SidebarTrigger`, shown at all widths (spec: toggles sidebar on desktop too) |
| `.bc` breadcrumb | **Keep** |
| `.search` (left-aligned after breadcrumb, 360 px) | **Keep, but centered** (requested) |
| `.tlogo` "KB / Kalinaw Bank" | **Keep**, right edge |
| `.env` PROD badge | **Drop** (requested) |
| `.role` account switcher + popover | **Drop** (requested); sign-out moves to sidebar footer |
| `.simbtn` "Run simulation" | **Drop** (requested) |
| `.iconbtn` notifications bell | **Drop** (not requested) |

## Goals / Non-Goals

**Goals:** a reusable `SiteHeader` that matches the prototype; one route registry for breadcrumbs; working, backend-enforced application search.

**Non-Goals:** sidebar navigation content, notifications, loan search, global shortcut (`/` or Ctrl+K), dark mode, per-tenant branding.

## Decisions

1. **Placement.** `SidebarProvider` > `AppSidebar` + `SidebarInset` > `SiteHeader` + `<main>`, in `app/cases/layout.tsx` (later promoted to a `(console)` route-group layout when more top-level routes exist). `SiteHeader` is a server component shell with two small client islands: `Breadcrumbs` (needs `usePathname`) and `HeaderSearch`. The shadcn `SidebarTrigger` is already a client component.
2. **True centering.** Header is a 3-column grid: `grid-cols-[1fr_minmax(0,360px)_1fr]`. Left cell = trigger + breadcrumb, middle = search, right cell = bank identity (`justify-self-end`). The search stays centered no matter how long the breadcrumb or bank name is. Flex + `margin: auto` was rejected: it centers in the *leftover* space, not the header. Under 1100 px the right cell empties; under 520 px the search cell is hidden and the grid falls back to `auto 1fr`.
3. **Breakpoints** copy the prototype: 1100 px (hide bank identity), 860 px (hide breadcrumb, sidebar becomes drawer), 520 px (hide search). Defined as Tailwind custom screens (`@theme --breakpoint-bank: 1100px`, etc.) rather than approximating with `md`/`lg`.
4. **Route registry** `src/lib/routes.ts`: `{ pattern, group, label, parent? }[]`. `/cases/[id]` resolves to group `Applications`, parent `All applications` (`/cases`), tail = application reference. The detail page passes the reference down via a small `<BreadcrumbTail reference=…>` set in the page (server component fetches the case anyway), avoiding a second API call from the header. Unknown pathname → `null`.
5. **Search API.** Extend `GET /applications` with `q` and `limit` (DTO validation, `ILIKE` with escaped `%`/`_`/`\`, matches `applicant.fullName` or `reference`). Chosen over a dedicated `/search` endpoint: reuses the existing role guard, list projection and newest-first order, and adds no new surface. The browser never holds the API token (httpOnly cookie), so the client calls a Next route handler `GET /api/search?q=` that proxies to the API with the cookie token and returns the trimmed projection `{id, reference, applicantName, productName}`.
6. **Search UX.** 250 ms debounce, `AbortController` to drop stale responses, ARIA combobox pattern (`role="combobox"`, `aria-expanded`, `aria-controls`, `role="listbox"`/`option`, `aria-activedescendant`). Dropdown is a plain absolutely positioned panel (as in the prototype), not a Popover, so typing never loses focus.
7. **Bank identity.** `BANK_NAME` in `lib/config.ts` (env `BANK_NAME`, default `Kalinaw Bank`); `bankInitials(name)` is a pure function with unit tests. Single-tenant for now; multi-tenancy would supply the name from the session.
8. **Tokens.** The backoffice theme is currently generic slate/blue. Add only what the header needs to `@theme` (`ink-900/800/700`, `gold-500/700`, `slate-050/300`, `border` alpha colors, `--focus` ring). No wholesale re-theme; that is a separate change.
9. **Sign-out.** Sidebar footer (`SidebarFooter`) shows avatar initials, name, role label and a Sign out form action (reuses `signOut`). Minimal sidebar so the trigger has something to toggle; navigation items arrive with the sidebar change.

10. **Visual values (from the prototype).** Header: white background, 1 px bottom border `rgba(45,45,61,.12)`, padding 12 px 24 px (16 px side padding below 860 px), 12 px gap. Trigger: 34×34 px, 10 px radius, 1 px border. Breadcrumb: 14 px, muted text; current page bold in strong text color; separators slate-300. Search input: background slate-050, 12 px radius, 1 px border, 36 px left padding, 16 px icon at 12 px. Badge: 26×26 px, 8 px radius, gold-500 background, ink-900 text, 11 px weight 800. Bank name: 13 px weight 700. Focus ring: 3 px, `rgba(216,135,40,.40)`.
11. **How visual scenarios are verified.** "Header present and sticky", "Centered placement" and "Focus ring" are checked in the manual walk (task 5.2), not by automated tests: jsdom has no layout, and a browser-test harness is not in the repo yet. Everything else has an automated test.

12. **Reconciled with `ui-foundation` (merged to `main` before this change).** `main` already provides the sidebar shell, brand tokens, `components/ui/*` (shadcn), user row with log-out, and `lib/initials`. This change therefore reuses them instead of adding a second copy: only `components/ui/breadcrumb.tsx` is added; the header uses `main`'s semantic tokens (`foreground`, `muted-foreground`, `background`, `ring`) and adds only `ink-900`, `gold-500`, `hairline`, `crumb-sep` and the three breakpoints, with the prototype's exact values. `hooks/use-mobile.ts` and the sidebar's `md:` classes are moved to the 860 px (`nav:`) breakpoint so drawer, trigger and breadcrumb agree. Decisions 8 and 9 above are superseded accordingly; the sidebar footer is `main`'s.

## Risks / Trade-offs

- [Prototype's 860 px breadcrumb breakpoint does not match the sidebar drawer breakpoint shadcn uses (768 px)] → set `useIsMobile` breakpoint to 860 px so drawer, trigger behavior and breadcrumb hiding agree.
- [Search leaks applications a role should not see] → role rules stay on the API; all four current roles may list applications, so behavior is unchanged. Test asserts 401 without token.
- [`ILIKE` with leading wildcard cannot use a btree index] → fine at demo volume; note a trigram index as follow-up if lists grow.
- [Hiding bank identity <1100 px leaves no bank name on laptops/tablets] → matches the prototype; revisit with design if it hurts.
- [Removing the user chip hides role context] → name and role are in the sidebar footer; if reviewers want them in the header, add as a follow-up (explicitly excluded now with the account switcher).

## Open Questions

- Should the bell/notifications and role title chip return later? Left out because they were not in the requested list.
- Confirm the bank name source ("Kalinaw Bank" is what the prototype hardcodes).

# Tasks

## 1. Backend search (packages/base, apps/api)

- [x] 1.1 Extend `ListApplicationsQuery` with `q` (trimmed string, 1–100) and `limit` (int 1–50) — verify: e2e "Overlong query" returns 400 problem details.
- [x] 1.2 Application service filter: `ILIKE` on applicant full name or reference with `%`, `_`, `\` escaped, newest first, honor `limit` — verify: e2e for "Filter by q", "Wildcards are literal", "Result cap".
- [x] 1.3 Confirm global JWT guard covers the filtered list — verify: e2e "Unauthenticated search".

## 2. Frontend foundations (apps/backoffice)

- [x] 2.1 Add shadcn `breadcrumb` (sidebar, input, sheet etc. come from `ui-foundation` on `main`; paths are `components/ui/*`) — originally: `sidebar`, `breadcrumb`, `input` (+ `sheet`, `tooltip`, `separator` they depend on); set mobile breakpoint to 860 px — verify: `pnpm --filter @wb-lending/backoffice build`. _(sidebar/breadcrumb/input via shadcn CLI into components/shadcn (aliased to avoid clash with components/ui.tsx); build passes)_
- [x] 2.2 Add header tokens to `globals.css` `@theme` (ink, gold, slate-050/300, border alphas, focus ring) and custom breakpoints 1100/860/520 — verify: build succeeds, tokens render in the badge. _(tokens added; badge rendering confirmed in 5.2)_
- [x] 2.3 `BANK_NAME` in `lib/config.ts` and pure `bankInitials()` — verify: Vitest for "Initials from name", "One-word name".
- [x] 2.4 `lib/routes.ts` registry and `resolveBreadcrumb(pathname, tail?)` — verify: Vitest for "List screen", "Detail screen", "Unknown route".

## 3. Header components (apps/backoffice)

- [x] 3.1 `SiteHeader` 3-column grid with sticky, border, padding and gap per `design.md` — verify: component test for "Included elements" and "Excluded prototype elements"; "Header present and sticky" checked manually in 5.2. _(sticky confirmed manually in 5.2)_
- [x] 3.2 `Breadcrumbs` client component + `BreadcrumbTail` for detail pages (`aria-current`, link to parent, hidden <860 px) — verify: tests for "List screen", "Detail screen", "Narrow screens".
- [x] 3.3 Bank identity component (badge `aria-hidden`, name text, hidden <1100 px) — verify: tests for "Initials from name", "Hidden on medium screens"; "Badge is distinct" checked manually in 5.2. _(badge contrast confirmed manually in 5.2)_
- [x] 3.4 `HeaderSearch` combobox: debounce, abort stale, up to 5 results, "No matches", Escape/outside-click close, arrow/Enter selection, clear on open — verify: tests for "Match by applicant name", "Match by reference", "Open a result", "No matches", "Result cap" (UI half: exactly 5 shown), "Dismiss", "Keyboard selection". Responsive scenarios ("Hidden on very small screens", "Narrow screens", "Hidden on medium screens") are jsdom class-name checks only; confirm them for real in 5.2.
- [x] 3.5 Route handler `GET /api/search` proxying to the API with the cookie token and returning the trimmed projection — verify: handler test for 401 without cookie and happy path.
- [x] 3.6 Manual visual check (done within 5.2) of centering, focus ring and badge — verify: "Centered placement" (center delta ≤ 1 px at 1440 px), "Focus ring", "Badge is distinct". _(measured in the running app: search center delta 0 px at 1440, focus ring 3px rgba(216,135,40,.4) on trigger and search, badge 26x26 gold-500 on ink-900)_

## 4. Shell wiring

- [x] 4.1 (superseded by `ui-foundation`'s AppSidebar, which already has the user row and log-out) `AppSidebar` minimal shell with `SidebarFooter` (initials avatar, name, role label, Sign out) — verify: test for "Sign out from the sidebar".
- [x] 4.2 Rewrite `app/cases/layout.tsx` to `SidebarProvider` > `AppSidebar` + `SidebarInset` > `SiteHeader` + `main`; sign-in page stays header-free — verify: tests for "No header before sign-in", "Collapse and expand on desktop", "Drawer on a narrow screen", "Keyboard operation".

## 5. Docs and manual check

- [x] 5.1 Update `docs/CONTEXT.md` Assumptions (no PRD ID for the header, bank name source, excluded prototype elements) and `docs/AI_LOG.md` (prototype artifact summary missed the header; used raw HTML) — verify: diff reviewed. _(CONTEXT.md assumption and AI_LOG row added)_
- [x] 5.2 Manual walk of every Scenario in the running app at 1440, 1000, 800 and 480 px (includes the visual and responsive scenarios above) — verify: ticked here with notes. _(walked 1440/1000/800/480 with headless Chrome against API :3011 + backoffice :3010 (own DB). 1440: all four elements, search 360px centered (delta 0), bank identity shown. 1000: bank identity hidden. 800: breadcrumb hidden, sidebar is a drawer with overlay. 480: search hidden, only trigger. Sticky confirmed (header top 0 after scrolling 1200px). Search by name/reference, 5 results cap, Escape, No matches, keyboard open, breadcrumb on detail/new, sign out from sidebar all verified)_

_Tasks 5.1 must land in the same PR as the code._

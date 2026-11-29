# Proposal

## Why

The backoffice has a placeholder header (wordmark on the left, user name and Sign out on the right). The approved prototype ("WhiteBank Lending Prototype", Work queues screen) defines the real staff-console header: a sidebar trigger, a breadcrumb, a centered search bar and the bank identity. Building it once as a shared shell piece means every later screen (queues, review, booking) gets consistent orientation and search without redoing it.

**PRD reference:** none. `docs/CONTEXT.md` has no requirement ID for the staff-console header or search; this change is driven by the approved prototype. Recorded as an assumption in `docs/CONTEXT.md` (task 5.1). Affected modules: `apps/backoffice` (shell, header), `packages/base` application module (`GET /applications` filter).

## What Changes

- New `SiteHeader` for `apps/backoffice`, built on the shadcn/ui Sidebar primitives (`SidebarTrigger`, `Breadcrumb`) and rendered at the top of the page area (`SidebarInset`) on every signed-in screen. It replaces the header in `src/app/cases/layout.tsx`.
- Header contents, left to right:
  1. **Sidebar trigger** — shows/hides the sidebar (off-canvas drawer on narrow screens).
  2. **Breadcrumb** — `Group / Page`, or `Group / Parent / Detail id` on detail pages, derived from one route registry.
  3. **Search bar, horizontally centered** — finds applications by applicant name or reference and opens the case.
  4. **Bank identity** — initials badge plus bank name.
- Search is served by the backend: `GET /applications` gains an optional `q` filter (case-insensitive match on applicant name or reference), role-checked like the existing list.
- Prototype elements deliberately **not** built: PROD environment badge, account/role switcher, "Run simulation" button. The notifications bell and role-title chip from the prototype are also left out (not requested).

Out of scope: sidebar contents/navigation groups, notifications, loan search (no loans exist yet), global keyboard shortcut, dark mode, multi-tenant bank branding, real SSO.

## Capabilities

### New Capabilities
- `staff-header`: the persistent top bar of the staff console — sidebar trigger, breadcrumb, centered application search, bank identity.

### Modified Capabilities
_None._ (The `q` filter is specified inside `staff-header` because `loan-application` is still an unarchived delta in `foundation`; fold it into that capability when `foundation` is archived.)

## Impact

- `apps/backoffice`: new `components/site-header/*`, `lib/routes.ts` (breadcrumb registry), `lib/config.ts` (`BANK_NAME`), shadcn `sidebar`/`breadcrumb`/`input` components, brand tokens in `globals.css`, layout change in `app/cases/layout.tsx`.
- `packages/base` (application module): `q` query param on `GET /applications` + DTO + e2e tests.
- Dependency: the sidebar itself. Its navigation content is a separate change; this change only mounts `SidebarProvider` with a minimal sidebar so the trigger has something to toggle.
- User name/role display and **Sign out** leave the header; they move to the sidebar footer (as in the prototype) so sign-out is never lost.

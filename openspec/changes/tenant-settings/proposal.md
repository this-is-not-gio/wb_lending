## Why
The PRD's Platform section gives the tenant administrator the bank's tenant settings: branding and localisation (LND-PLT-003), identity and roles (LND-PLT-001), an immutable audit of configuration actions (LND-PLT-004) and feature flags for modules (LND-PLT-006). The approved prototype has three screens for it: Tenant settings and modules, Users and roles, and an audit trail. `integrations-console` gives Leo Santiago the role, the `admin_audit` table and the Integrations screen. This change adds the rest of his Configuration menu: a read-only tenant card, switches for the two optional modules (Collections, Email and file intake) that the **backend** enforces, a read-only users list, and the full audit page.

Part of the epic `docs/epics/tenant-admin.md` (slice T2). Depends on `integrations-console` (T1). It is the first to be cut if time runs out.

## What Changes
- **Tenant card (read-only):** `GET /admin/tenant` returns Kalinaw Bank, Manila region, PHP, English and Filipino, and the PH 2026 BSP holiday calendar, from configuration. Single tenant; nothing is editable.
- **Module flags:** a `tenant_module` table with `COLLECTIONS` and `EMAIL_INTAKE`, both on. `PUT /admin/tenant/modules/:key` with `{ "enabled": boolean }` (tenant administrator only) switches one and writes an `admin_audit` row. Setting the current state writes nothing.
- **Backend enforcement (R3):** a global `ModuleGuard` answers 404 problem-details (`/problems/module-disabled`) for every route under a disabled module's prefix (`/collections` for Collections, `/intake` for Email and file intake). Existing records are kept and return when the module is turned back on.
- **Navigation follows:** `GET /auth/me` also returns the enabled modules; the sidebar hides a disabled module's entry for everyone (the approver's Restructuring and Write-offs entries follow Collections), and its page shows "This module is turned off" instead of failing.
- **Users and roles (read-only):** `GET /admin/users` lists the seeded human staff with role and scope (approval limit and grades for approvers); sign-in is shown as "Simulated SSO".
- **Screens:** `/admin/tenant` (tenant card and Modules card with a confirm dialog), `/admin/users`, `/admin/audit` (full configuration activity list). Three new items in the Configuration group.

## Capabilities
### New Capabilities
- `tenant-settings`: tenant card, module flags and their enforcement, users list, audit page and the three admin screens.

### Modified Capabilities
- `backoffice-ui`: navigation hides the entries of disabled modules (including Restructuring and Write-offs with Collections), and the Configuration group lists the three new pages.
- `staff-access`: the tenant administrator's deny-by-default rule yields to the module-disabled 404 while a module is off.
- `collections-queue`: the queue and summary 403 statements apply while the module is on; while it is off every role gets 404.

## Impact
- `packages/base`: `admin/` module gains `TenantService`, `ModuleGuard` (registered as an app-level guard in `apps/api/src/app.module.ts` between the existing `JwtAuthGuard` and `RolesGuard`), `tenant_module` entity, `GET /admin/tenant`, `PUT /admin/tenant/modules/:key`, `GET /admin/users`; `GET /auth/me` adds `enabledModules` (read directly through the controller's `DataSource`); migration seeds the two flags.
- `packages/core`: the `/auth/me` user type gains `enabledModules`.
- `apps/api/test`: new `tenant-settings.spec.ts`; `helpers.ts` resets `tenant_module` to enabled.
- `apps/backoffice`: `app/admin/{tenant,users,audit}/`, `components/admin/`, `lib/nav.ts` (`navItems(role, modules)`, with the `module` tag on Collections, Intake, Restructuring and Write-offs), `withModuleOff` wrappers on the collections, intake, restructuring and write-offs pages, `apps/api/src/setup.ts` (collapses `//` before routing), `lib/api.ts`, `lib/types.ts`, `app-shell` passes modules to the sidebar, module-off notice component.
- **Sequencing:** `integrations-console`, `collections-queue` and `email-file-intake` (with restructuring and write-offs) are all merged into main; this change builds on them. The guard works from a route-prefix table, so it needs no change to their controllers.
- **Out of scope:** editing the tenant card, branding upload, per-module roles or limits, creating or editing users or roles, real SSO and MFA, product and rule configuration (C1 `product-config`, on hold), multi-tenancy (PLT-002), flags other than the two modules, caching of flag reads.

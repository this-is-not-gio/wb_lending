## 0. Preconditions
- [x] 0.1 Confirm `integrations-console` is merged into main (role, `admin_audit`, `AuditService`, admin module, Configuration nav group, app shell) and merge main into this branch. Stop and report if it is not
- [x] 0.2 Resolved: `collections-queue` and `email-file-intake` are merged (`/collections`, `/intake` controllers and pages), so group 7 applies in full

## 1. Migration and entities
- [x] 1.1 Migration: `tenant_module` with the check on keys, seeded with `COLLECTIONS` and `EMAIL_INTAKE` enabled (design decision 1); down migration drops it
- [x] 1.2 `TenantModule` entity registered; `helpers.ts` `resetCases` resets both flags to enabled

## 2. Guard and services
- [x] 2.1 `module-routes.ts` and `ModuleGuard` (normalised, case-insensitive, segment-wise prefix match; 404 `/problems/module-disabled`), with `apps/api/src/setup.ts` collapsing repeated slashes before routing, added to `apps/api/src/app.module.ts` as an `APP_GUARD` provider between `JwtAuthGuard` and `RolesGuard` (design decision 2)
- [x] 2.2 `TenantService`: `getTenant()`, `setModule()` (one transaction: audit row then update), `enabledModules()`; `tenant.config.ts` (design decisions 4–5)
- [x] 2.3 `AdminController`: `GET /admin/tenant`, `PUT /admin/tenant/modules/:key`, `GET /admin/users` (all `TENANT_ADMIN`); `GET /auth/me` returns `enabledModules`, queried directly in `AuthController` via its `DataSource` (design decisions 5–6)

## 3. API tests (`apps/api/test/tenant-settings.spec.ts`)
- [x] 3.1 Scenarios "Leo reads the tenant", "Both on by default", and "Other roles refused" for the tenant card (also the toggle endpoint)
- [x] 3.2 Scenarios "Toggle is audited", "Same state writes nothing", "Non-admin refused", "Bad input" (unknown key 404, non-boolean 400, no row); plus a test that a failing flag update rolls back its audit row (design decision 4)
- [x] 3.3 Guard unit tests: segment-wise matching (`/collections`, `/collections/x` match, `/collections-x` does not), disabled → 404 for every role including one the route would refuse, missing token still 401, the table lists exactly the two modules and their prefixes, and normalisation: `/Collections/queue`, `/INTAKE//batches/` (the `//` collapsed by `setup.ts`) and `/intake/batches?x=1` all match (Scenario "Letter case and slashes do not bypass")
- [x] 3.4 Scenarios "Other routes unaffected" and "Modules listed" (`enabledModules` for Paolo with Collections off); "Role refusals do not leak a disabled module" (Rina and Leo get 404 while off, 403 when on) runs against the real routes
- [x] 3.5 Scenario "Staff listed with Rina's limit" (limit 100000000 centavos, grades A, B, C, no Decision engine) and "Other roles refused" for the users list (Marco gets 403)

## 4. Backoffice data and nav
- [x] 4.1 `lib/types.ts` (`enabledModules`, tenant, user and audit types), `lib/api.ts` (`getTenant`, `getAdminUsers`, `getAdminAudit` if not present), `setModule` server action in `app/actions.ts`
- [x] 4.2 `lib/nav.ts` `navItems(role, enabledModules)` with the optional `module` tag and the three new Configuration items; `components/app-shell.tsx` and `app-sidebar.tsx` pass and use the modules
- [x] 4.3 `lib/module.ts` `withModuleOff` and `components/admin/module-off.tsx` (design decision 7)
- [x] 4.4 `lib/nav.test.ts` and `app-sidebar.test.tsx`: Scenarios "Collections entry hidden", "Intake entry hidden", "All modules on", "Four items", "Active item"

## 5. Screens
- [x] 5.1 `components/ui/switch.tsx` (shadcn) if absent; `lib/scope.ts` with a unit test for "Authority ₱1,000,000 · grades A–C" and "—"
- [x] 5.2 `app/admin/tenant/page.tsx` and `components/admin/modules-card.tsx` (confirm dialog on turn-off only)
- [x] 5.3 `app/admin/users/page.tsx`; `app/admin/audit/page.tsx` with the empty state

## 6. UI tests (Vitest, jsdom, API and actions mocked)
- [x] 6.1 `modules-card.test.tsx`: Scenarios "Cards shown", "Turn off needs confirmation" (Cancel keeps it on), "Turn on directly", "Refused change"
- [x] 6.2 `app/admin/users/page.test.tsx`: Scenario "Users table"
- [x] 6.3 `app/admin/audit/page.test.tsx`: Scenarios "Audit rows shown" and "Empty"
- [x] 6.4 `module-off.test.tsx`: Scenario "Collections page while off" (page wrapper renders the notice for the problem type)

## 7. Real routes
- [x] 7.1 Wrap `app/collections/page.tsx` and `app/intake/page.tsx` with `withModuleOff`; add "Collections off", "Back on, records intact" (loans and history unchanged) and "Intake off" (drafts still listed) against the real routes in `tenant-settings.spec.ts`

## 8. Verify
- [x] 8.1 `pnpm test` and `pnpm build` pass
- [x] 8.2 Manual with `pnpm preview`: Leo turns Collections off (confirm) → Jun's menu item is gone and `/collections` shows the notice, API returns 404; turn on → data back; Users and roles shows Rina's limit; Audit log lists both toggles; Paolo gets 403 on `/admin/*`
- [x] 8.3 `docs/CONTEXT.md`: assumptions (flags are two modules, 404 when off, records kept, tenant card is configuration, new module routes go under the prefix table); `docs/AI_LOG.md`: why a prefix table instead of decorators

## 9. Restructuring and write-offs follow Collections
- [x] 9.1 `lib/nav.ts`: tag the approver's Restructuring and Write-offs entries with `module: 'COLLECTIONS'`; wrap `app/restructuring/page.tsx` and `app/write-offs/page.tsx` with `withModuleOff`
- [x] 9.2 Tests: `nav.test.ts` and `app-sidebar.test.tsx` (Rina sees neither entry with Collections off, both when on), page tests for both pages, and in `tenant-settings.spec.ts` the scenario "Restructuring and write-offs follow Collections" (404 `/problems/module-disabled` for Rina and Jun while off; data intact after)
- [x] 9.3 Deltas for `backoffice-ui`, `staff-access` and `collections-queue`; `/simulators/clock` and `/simulators/borrower` stay outside the prefix table

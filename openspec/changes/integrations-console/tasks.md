## 0. Preconditions
- [x] 0.1 Confirm `booking-workspace` is merged into main and merge main into this branch. Stop and report if it is not
- [x] 0.2 Find where the simulator switches live now (`components/case/next-action-card.tsx` or `components/booking/booking-actions.tsx`) and note the file in the PR
- [x] 0.3 Check whether `collections-queue` is merged (a `ClockController`, `Role.COLLECTIONS`); if yes, do group 7, otherwise skip it

## 1. Contracts and role
- [x] 1.1 `packages/contracts`: add `kind: 'OUTAGE' | 'TIMEOUT'` (default `OUTAGE`) to `BureauUnavailableError` and `ServiceUnavailableError`; unit test the default and the value
- [x] 1.2 `packages/core/src/roles.ts`: add `Role.TENANT_ADMIN`; add the `@AnySignedIn()` marker and the `RolesGuard` rule from design decision 1; unit tests for: unlisted route 403 for `TENANT_ADMIN`, listed route allowed, `@AnySignedIn()` allowed, other roles unchanged (Scenarios "Unlisted route refused", "Other roles keep their access")
- [x] 1.3 Mark `GET /auth/me` with `@AnySignedIn()`
- [x] 1.4 `simulators.ts` and `bureau.simulator.ts`: throw the right `kind` in `TIMEOUT` mode and in the timeout races; `fetchBureauResult` returns `kind` on `UNAVAILABLE`; extend the existing simulator specs

## 2. Migration and seed
- [x] 2.1 Migration: `admin_audit`, `integration_call`, indexes and the two append-only triggers (design decision 3); down migration drops them
- [x] 2.2 Seed: Leo Santiago (id `…0009`, `TENANT_ADMIN`) in `STAFF`, `SEED.staff.leo`; update `helpers.ts` `resetCases` to truncate the two tables
- [x] 2.3 Entities for both tables registered in the base module's entity list

## 3. Admin module (API)
- [x] 3.1 `packages/base/src/admin/`: `AdminModule`, `IntegrationRegistry` with the three descriptors, `CallRecorder`, `AuditService`, `AdminService.setMode` (design decisions 5–7); export from `packages/base/src/index.ts` and `modules.ts`
- [x] 3.2 `AdminController`: `GET /admin/integrations`, `GET /admin/integration-calls`, `GET /admin/audit` with validation and problem-details (design decision 8)
- [x] 3.3 Guard the three `/simulators/*` controllers with `@Roles(Role.TENANT_ADMIN)`, route them through `AdminService.setMode`, unify unknown mode to 400
- [x] 3.4 Wrap the bureau call in `DecisioningService` and both calls in `BookingService.confirm` with `CallRecorder.record`
- [x] 3.5 Unit tests for `CallRecorder`: `OK`, `OUTAGE`, `TIMEOUT`, `ERROR` mapping (including a returned `UNAVAILABLE` result from `fetchBureauResult`, mapped by its `kind`), original error rethrown, insert failure swallowed and result unchanged (Scenario "Logging failure is harmless")

## 4. API tests (`apps/api/test/integrations-console.spec.ts`)
- [x] 4.1 Scenarios "Leo sees every adapter", "Status follows the switch", "Sandbox and live unavailable"
- [x] 4.2 Scenarios "Other roles refused" (all four roles, every admin route and one `PUT /simulators/*`) and "Not signed in"
- [x] 4.3 Scenarios "Switch is recorded", "Same mode writes nothing", "Unknown mode", "Audit failure blocks the change" (swap the audit insert to throw; assert the mode is unchanged)
- [x] 4.4 Scenarios "Audit row cannot be changed" and "Call row cannot be changed" (raw `UPDATE` and `DELETE` through the data source; assert the trigger error)
- [x] 4.5 Scenarios "Successful bureau call logged", "Bureau outage logged" (Leo sets `OUTAGE`, Paolo submits, assert `REFERRED` with the bureau-unavailable reason and an `OUTAGE` row), "Calls carry no payload"
- [x] 4.6 Scenario "Core banking timeout then retry" (retry uses a fresh key: booking replays a stored 503 for the same key, see AI_LOG; spec text needs update) (`CORE_TIMEOUT_MS=300`; Leo sets `TIMEOUT`; Marco prepares; Ella confirms → 503, `PENDING_CHECKER`; Leo restores; Ella confirms with the same key; one loan account; log shows `TIMEOUT` then `OK`; last-call in `GET /admin/integrations`, covering "Last call shown")
- [x] 4.7 Scenarios "Newest first and filtered", "Limit respected", "Bad filter", "Audit list"
- [x] 4.8 `staff-access.spec.ts`: Scenarios "Sign in as the tenant administrator", "Sign-in list shows only people" (five users), "Tenant administrator cannot read cases", "Unlisted route refused", "Own identity allowed", "Other roles keep their access"
- [x] 4.9 Update `credit-bureau.spec.ts` (Leo sets modes; replace "Any signed-in role may use the switch" with Scenarios "Other roles refused" and "Unknown mode" → 400), `core` switch tests in `booking.spec.ts`, and every other test that PUTs a simulator mode (grep `simulators/`), including those of merged in-flight changes

## 5. Backoffice
- [x] 5.1 `lib/types.ts` (`Role` adds `TENANT_ADMIN`, admin response types), `lib/config.ts` (Leo in `DEMO_STAFF`, `ROLE_LABELS`), `lib/api.ts` (`getIntegrations`, `getIntegrationCalls`, `getAdminAudit`; remove `getSimulatorModes`)
- [x] 5.2 `lib/home.ts` `homePath(role)`; use it in `app/actions.ts` sign-in and `app/page.tsx`
- [x] 5.3 `components/app-shell.tsx` extracted from `app/cases/layout.tsx`; `app/admin/layout.tsx` uses it; `lib/nav.ts` Configuration group, icon `plug`; `components/app-sidebar.tsx` icon map and groups
- [x] 5.4 `app/actions.ts` `setAdapterMode(key, mode)` with revalidation; delete `setSimulatorMode`
- [x] 5.5 `components/admin/integrations-view.tsx` and `app/admin/integrations/page.tsx`: Providers tab, banner, Restore, disabled sandbox and live, Configuration activity card, Call log tab with service filter, 403 state (design decision 9)
- [x] 5.6 Remove the switches and `simulators` prop from the case page and its Next action card (and `booking-actions.tsx` if it holds them); add the retryable-failure hint from `bookingRequest.lastError`

## 6. UI tests (Vitest, jsdom, API and actions mocked)
- [x] 6.1 `lib/nav.test.ts`, `components/app-sidebar.test.tsx`: Scenarios "Tenant administrator sees Configuration", "Integrations is active"; others have no Configuration group
- [x] 6.2 `lib/home.test.ts` and sign-in tests: Scenarios "Leo lands on Integrations", "Others land on work queues", "Root path"
- [x] 6.3 `components/admin/integrations-view.test.tsx`: Scenarios "Providers tab", "Switching from the screen", "No banner when healthy", "Restore", "Sandbox and live disabled", "Call log tab", "Filter by service", "Switch refused"
- [x] 6.4 `app/admin/integrations/page.test.tsx`: Scenario "Not the administrator" (mock a 403)
- [x] 6.5 `components/case/next-action-card.test.tsx` (and booking-actions test if moved): Scenarios "Switches gone" (update the test that expects the selects) and "Retryable failure hint"
- [x] 6.6 Login tests: five employees listed, Leo selectable (Scenario "Sign-in list shows only people" on the UI side)

## 7. Collections clock (only if 0.3 says collections is merged)
- [x] 7.1 Guard `GET/PUT /simulators/clock` with `@Roles(Role.TENANT_ADMIN)`, route through `AdminService.setMode`-style audit (`clock`, value is the ISO string or `REAL`), register a fifth descriptor (category "Time", fallback "Use real time") and update its tests

## 8. Verify
- [x] 8.1 `pnpm test` and `pnpm build` pass
- [ ] 8.2 Manual walk of the demo journey with `pnpm preview`: Leo opens Integrations and sees three simulated providers; bureau Outage → Paolo submits → referred "Credit bureau unavailable"; core banking Timeout → Ella's confirm fails retryable → Restore → retry with the same key → one account; Call log shows failed and successful calls; Configuration activity lists each switch; Paolo, Rina, Marco and Ella have no Configuration and get 403 on the endpoints
- [x] 8.3 `docs/CONTEXT.md`: replace the two "open to every signed-in staff member" assumptions with the admin-only rule; add assumptions (modes in memory, audit persists; call log has no payloads; all providers simulated; Leo's seed; deny-by-default for `TENANT_ADMIN`); tick the failure-injection visibility item. `docs/AI_LOG.md`: why the guard is deny-by-default and why calls are recorded at the call site

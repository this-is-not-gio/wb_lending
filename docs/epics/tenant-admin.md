# Epic: Tenant administration and the integrations console

**Status:** planned 30 Nov 2026. Build target: T1 on Mon 30 Nov; T2 if time allows; T3 stays on hold with the C1–C3 config plan.
**Sources:**
- PRD §4 Roles (Tenant administrator), §6.11 Platform (LND-PLT-001/003/004/006), §9.1 Integration hub (LND-IH-003/004/007/008), §6.1 Product configurator (LND-PC-001/005/006), flow F8.
- Approved prototype screens: `integrations` (Providers / Call log / Cost / Caching tabs), `tenant` (Tenant settings and modules), `users` (Users and roles), `products`.

**Persona:** **Leo Santiago, tenant administrator.** In the PRD he configures the bank's tenant: integrations, users and roles, modules, and checks product and rule changes made by credit risk.

## Why now
The challenge requires each simulated service to have failure injection, and the demo has to show the fallbacks working. Today the switches are scattered:

| Switch | Where it is today | Who can use it |
|---|---|---|
| Credit bureau | API only (`PUT /simulators/credit-bureau`), **no screen** | Any signed-in staff member |
| Core banking, disbursement | Selects inside the case page's next-action card | Any signed-in staff member |
| Business clock (collections) | `PUT /simulators/clock`, on the collections branch | Any signed-in staff member |

CONTEXT.md already records this as a demo shortcut: "a real system would restrict them to an admin role". The prototype puts these switches on **Configuration › Integrations** for the tenant administrator ("Simulate outage" / "Restore", with an "If unavailable" fallback column). This epic moves them there and makes the console the one place to stage every fallback for the video.

## Demo journey (acceptance)
1. **Leo opens Integrations.** He sees every adapter with its mode (Simulated), its health (Healthy / Outage / Timeout) and its fallback, for example "Credit bureau: route to manual review" and "Core banking: queue and retry (idempotent)". (IH-007, IH-008, IH-003)
2. **Bureau outage.** Leo sets the credit bureau to Outage. A banner reads "Credit bureau unavailable. New applications are routed to manual review instead of being declined." Paolo submits an application, and it is referred with "Credit bureau unavailable". (F2 fallback)
3. **Core banking outage at booking.** Leo sets core banking to Timeout. Ella confirms a booking, which fails as retryable. Leo restores it, Ella retries with the same idempotency key, and one loan account is created. (Booking fallback)
4. **Audit trail.** Each switch is recorded (who, what, from → to, when). The Call log tab shows the failed bureau and core calls next to the successful ones. (PLT-004, IH-004)
5. **Others are refused.** Paolo, Rina, Marco and Ella don't see Configuration, and get 403 on the switch endpoints. (R3)

Demo pass = steps 1–5 on the deployed app.

## Requirement coverage

| ID | Requirement | MVP treatment | Slice |
|---|---|---|---|
| IH-007 | Simulated provider per adapter with outages and timeouts | Existing simulators for bureau, core banking and disbursement, plus the business clock; listed in one registry | T1 |
| IH-008 | Provider mode per adapter, simulated output labelled | Mode is always **Simulated**; sandbox and live are shown disabled ("Not available in this environment") | T1 |
| IH-003 | Fallback rules | The fallback each adapter already has is shown as text; behaviour unchanged | T1 |
| IH-004 | Request/response log for every external call | Append-only `integration_call` row per simulator call (service, operation, case reference, latency, result) with no payloads, so nothing needs masking | T1 |
| PLT-004 | Immutable audit log of configuration actions | Append-only `admin_audit` table (actor, action, from → to, time) | T1 (switches), T2 (modules) |
| PLT-006 | Feature flags for modules | Collections and Email and file intake, enforced in the backend; nav follows | T2 |
| PLT-003 | Tenant branding and localisation | Read-only tenant card (Kalinaw Bank, Manila region, PHP, en/fil, PH 2026 BSP calendar) | T2 |
| PLT-001 | Identity, roles | Read-only Users and roles list from the seeded staff (role, scope, authority limit); SSO and MFA shown as "WhiteBank backoffice identity (simulated)" | T2 |
| PC-001/005/006 | Product configurator with versions and maker-checker | Already planned as **C1 `product-config`** (Leo and Celia Ortiz check each other). **On hold** | T3 = C1 |
| IH-005/006 | Result caching, per-call cost | Not built (the prototype's Cost and Caching tabs are static) | — |
| IH-002, PLT-002 | Per-tenant credentials, multi-tenancy | Phase 2 / not applicable: no real providers | — |

## Fit with the existing MVP
- **Role:** a new `TENANT_ADMIN` role and a seeded staff member, Leo Santiago, added to the sign-in role picker. Lands on `/admin/integrations`. He sees no case data in his nav (the PRD gives him Configuration, Reports and Audit).
- **Switch endpoints:**
  - **Kept:** `PUT /simulators/credit-bureau|core-banking|disbursement` (and `clock` once collections merges), now restricted to `TENANT_ADMIN`.
  - **New:** `GET /admin/integrations` returns one row per adapter.
  - **Spec changes:** this modifies the `credit-bureau-simulator` and `core-banking-simulator` specs and the two CONTEXT assumptions that say "open to every signed-in staff member". Tests that flip modes call the endpoint as Leo, or set the mode directly on the provider.
- **Case page:** the core-banking and disbursement selects leave `next-action-card` (on main). In their place, when a booking failed as retryable, the card shows "Core banking unavailable: retry when restored". This conflicts with `booking-workspace`, which also edits that card. **T1 should merge after booking-workspace.**
- **Mode is in memory** (as today). Restarting the API resets every adapter to its environment default. The audit row stays. Recorded as an assumption.
- **Non-negotiables:**
  - Backend role guard on every admin endpoint.
  - Audit rows for every switch (`activity_history` needs an application, so the admin audit gets its own append-only table with the review-actions trigger).
  - Synthetic data only.
  - Simulated output stays labelled as simulated.

## Slices (one OpenSpec change each)

### T1 `integrations-console` — IH-003/004/007/008, PLT-004 (switches). Size M
- **Migration:**
  - `TENANT_ADMIN` role and the Leo Santiago seed.
  - `admin_audit` (id, actor id/name/role, action, target, from_value, to_value, created_at) with an append-only trigger.
  - `integration_call` (id, service, operation, application_id null, outcome OK|OUTAGE|TIMEOUT|ERROR, latency_ms, created_at), append-only.
- **Domain:**
  - An `IntegrationRegistry` lists each adapter with key, category, provider label, current mode, fallback text and modes allowed.
  - A small `recordCall` wrapper in the bureau, core banking and disbursement adapters writes one `integration_call` row per call. It runs outside the business transaction, so a failed call is still logged.
- **API (all `TENANT_ADMIN`):**
  - `GET /admin/integrations`: rows plus the last call outcome per adapter.
  - `PUT /simulators/*`: now admin-only; writes an `admin_audit` row "Set credit bureau mode NORMAL → OUTAGE".
  - `GET /admin/integration-calls?service=&limit=50`: newest first.
  - `GET /admin/audit?limit=50`.
- **UI:**
  - Sidebar group **Configuration › Integrations** for TENANT_ADMIN.
  - `/admin/integrations` with tabs **Providers** and **Call log**.
  - **Providers** table: Category, Provider, Mode (Simulated pill), Status (Healthy / Outage / Timeout), Last call, If unavailable, and a mode select (Normal / Outage / Timeout).
  - The outage banner as in the prototype, plus a "Configuration activity" card listing recent audit rows.
  - Switches removed from the case page.
- **Scenarios:**
  - Leo sees every adapter.
  - Other roles get 403 on list, switch and log.
  - Switching writes an audit row with from → to.
  - Setting the same mode again writes no row.
  - Bureau outage, then submit: referred with "Credit bureau unavailable" and a call log row with outcome OUTAGE.
  - Core banking timeout, then booking fails as retryable. Restore, retry with the same key: one account.
  - The DB rejects UPDATE and DELETE on `admin_audit` and `integration_call`.
  - An invalid mode gets 400.
  - The case page no longer shows switches.

### T1b (optional) `screening-simulator` — closes a CLAUDE.md gap
CLAUDE.md lists KYC/AML and e-sign as simulated services behind their own interfaces with failure injection. Today:
- **Sanctions** is an applicant flag read directly by the rules.
- **e-sign** does not exist (there is no offer stage).

This slice adds an `AmlScreening` interface plus simulator (reads the seeded sanctions flag; Outage → the case is referred "AML screening unavailable", never auto-approved) and registers it in the console. e-sign stays with C3 `borrower-offer` (on hold). Size S–M. **Recommended if T1 lands before Mon 6 pm**, because a reviewer will check the non-negotiable list.

### T2 `tenant-settings` — PLT-001/003/004/006. Size S–M
- **Migration:** `tenant_module` (key, enabled, updated_at) seeded with `COLLECTIONS` and `EMAIL_INTAKE`, both on.
- **API:**
  - `GET /admin/tenant` returns the tenant card from env/config and the module states.
  - `PUT /admin/tenant/modules/:key` `{enabled}` (TENANT_ADMIN) writes an audit row.
  - A `ModuleGuard` returns 404 problem-details for a disabled module's endpoints (collections, intake). Existing records are kept.
  - `GET /auth/me` or a nav endpoint exposes the enabled modules so the sidebar hides them.
- **UI:**
  - `/admin/tenant`: the Kalinaw Bank card and the Modules card with toggles and a confirm dialog, using the prototype's copy ("Its screens leave the navigation for everyone. Existing records are kept.").
  - `/admin/users`: a read-only staff table with Person, Role, Scope (e.g. "Authority ₱1,000,000 · grades A–C") and Sign-in ("Simulated SSO").
  - `/admin/audit`: the full configuration activity list.
- **Scenarios:**
  - Collections off: Jun gets 404 on the queue, and the menu item is gone.
  - Back on: everything returns with records intact.
  - Non-admin toggling gets 403.
  - Toggling writes an audit row.
  - Users list shows the seeded staff with Rina's limit.
- **Dependency:** needs the collections-queue and email-file-intake merges first, or ship with only the modules already on main.

### T3 = C1 `product-config` (on hold)
Leo becomes the checker for Celia Ortiz's product drafts (and the reverse), as in the prototype's F8 story. It stays on hold with C2 and C3 until you say go. If it starts, it reuses T1's `TENANT_ADMIN` role and `admin_audit` table.

### Not built
Sandbox and live provider modes, credentials vault, cost tracking, result caching, API clients and webhooks screen, notification templates, workflow editor, approval matrix editor, platform console, multi-tenancy, real SSO and MFA.

## Plan and cut line
- **Now:** plan T1 (OpenSpec, verifier) and open a plan PR. Build it in its own worktree, on main after booking-workspace merges.
- **Next:** T1b if T1 is green by 6 pm. T2 after collections and intake merge.
- **Cut order if time runs out:** T2 first, then T1b. T1 is the one that matters for the challenge, because it makes the failure injection visible and puts it behind the right role.

## Merge conflicts to expect
- `lib/nav.ts` and the sidebar tests: booking-workspace, credit-committee, email-file-intake, collections and T1 all add items. Whichever merges last resolves it.
- `next-action-card.tsx`: booking-workspace and T1. Merge T1 second.
- `roles.ts` and the seed: collections adds `COLLECTIONS`, T1 adds `TENANT_ADMIN`.

## Assumptions to record in CONTEXT.md
- Failure-injection switches are restricted to the tenant administrator. This replaces the "open to every signed-in staff member" demo choice.
- Adapter mode lives in memory and resets on restart. Audit rows persist.
- Every provider is Simulated. Sandbox and live are shown but can't be enabled (IH-008).
- The call log stores no payloads, so there is nothing to mask.
- The tenant card is read-only configuration (single tenant, PLT-002 is Phase 2).

## Planning outcome (30 Nov 2026)
OpenSpec changes written and verified: `integrations-console` (T1), `screening-simulator` (T1b), `tenant-settings` (T2). Build order: T1 (after booking-workspace), then T1b, then T2. Changes to the scope above that the planning made:
- **T1 adds a backend rule the epic did not list:** `RolesGuard` treats `TENANT_ADMIN` as deny-by-default (a route must name the role or carry `@AnySignedIn()`, only `GET /auth/me` does). Without it Leo could read every case through routes that have no role list. This also needed `staff-access` deltas (five seeded people, "tenant administrator cannot read cases").
- **T1:** unknown mode on core banking and disbursement changes from 422 to 400, so all switches answer alike. `GET` on the switches is admin-only too. Leo's seed id is `00000000-0000-4000-8000-000000000009` (`WB-1009`). The audit row is written before the in-memory mode changes. `integration_call` is written at the service call site (not in the simulators), so swapped test providers are still logged. If collections merges first, its `/simulators/clock` gets the same guard (T1 task group 7).
- **T1b:** an AML outage refers (`AML_UNAVAILABLE`) and never approves; a low score or another knockout still declines. Rule-set version is not bumped. Known limitation: no "re-run screening" for referred cases.
- **T2:** module flags are enforced by a route-prefix table in a global `ModuleGuard` (404 `/problems/module-disabled`, case-insensitive), not by decorators on the collections and intake controllers, so T2 does not depend on those merges. Enabled modules come from `GET /auth/me`. The 404 takes precedence over the 403 rules of those routes while a module is off.
- Cut line is unchanged: T2 first, then T1b.

## Product owner answers (30 Nov 2026)
- **422 → 400 on core banking and disbursement unknown modes:** accepted.
- **Collections clock switch (`/simulators/clock`):** build it under the same `TENANT_ADMIN` guard, but it is cosmetic only (a demo convenience, not a control the epic depends on or tests deeply).
- **AML "no re-screening" limitation:** accepted for now; keep it recorded in `docs/CONTEXT.md` and `docs/AI_LOG.md` (screening-simulator task 5.3).
- **Sidebar shell and sign-in list requirement text across the in-flight changes:** the merged wording may drift while branches land; clean it up once at the end, after all changes are merged.

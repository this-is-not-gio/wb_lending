## Why
The challenge requires every simulated external service to have a failure-injection switch, and the demo has to show the fallbacks working (PRD IH-007, IH-008, IH-003, IH-004; PLT-004). Today the switches are scattered and open to everyone: the credit bureau has an API but no screen, core banking and disbursement are selects inside the case page's Next action card, and every signed-in staff member can flip them. `docs/CONTEXT.md` records this as a demo shortcut ("a real system would restrict them to an admin role"). The approved prototype puts them on **Configuration › Integrations** for the tenant administrator. This change builds that screen, restricts the switches to a new `TENANT_ADMIN` role (persona Leo Santiago, flow F8), and records who flipped what and which external calls succeeded or failed.

Part of the epic `docs/epics/tenant-admin.md` (slice T1).

## What Changes
- **Tenant administrator role:** new `TENANT_ADMIN` role and seeded staff member Leo Santiago, added to the sign-in choices. He lands on `/admin/integrations`. The backend denies him every route that does not list his role explicitly (no case data, no customer list), except `GET /auth/me`.
- **Switches are admin-only:** `GET` and `PUT /simulators/credit-bureau`, `/simulators/core-banking` and `/simulators/disbursement` accept only `TENANT_ADMIN` (others 403). An unknown mode is 400 on all three. **BREAKING** for the "open to every signed-in staff member" demo choice, recorded in CONTEXT.md.
- **Admin audit:** every mode change writes an append-only `admin_audit` row (actor, action, target, from → to, time). Setting the mode a service already has writes nothing.
- **Integration call log:** every call to the bureau, core banking and disbursement adapters writes an append-only `integration_call` row (service, operation, application id if any, outcome `OK | OUTAGE | TIMEOUT | ERROR`, latency, time). No request or response payloads are stored, so nothing needs masking.
- **Integration registry and read API (TENANT_ADMIN):** `GET /admin/integrations` (one row per adapter: category, provider label, mode, status, fallback text, last call), `GET /admin/integration-calls?service=&limit=` and `GET /admin/audit?limit=`.
- **Integrations screen (`/admin/integrations`):** tabs **Providers** and **Call log**; an outage banner; a "Configuration activity" card of recent audit rows; sandbox and live shown disabled ("Not available in this environment").
- **Case page:** the core banking and disbursement selects leave the Next action card. A booking that failed as retryable shows "Core banking unavailable: retry when restored" instead.
- **Sidebar and landing:** a **Configuration › Integrations** group for the tenant administrator, who sees no work queues. Sign-in sends each role to its home page.

## Capabilities
### New Capabilities
- `integrations-console`: the integration registry, admin-only switches and audit, the call log, the read endpoints and the Integrations screen.

### Modified Capabilities
- `credit-bureau-simulator`: "Mode switch endpoint" becomes tenant-administrator only and audited.
- `core-banking-simulator`: "Switch endpoints" becomes tenant-administrator only and audited; unknown mode is 400 (was 422).
- `staff-access`: a fifth seeded role; the sign-in list; "Backend role permissions" excludes the tenant administrator from case data; new requirement that the administrator reaches only routes that name his role.
- `backoffice-ui`: the sidebar shell shows Configuration for the tenant administrator; new requirement for the landing page by role.

## Impact
- **Contracts:** `BureauUnavailableError` and `ServiceUnavailableError` gain a `kind` (`OUTAGE | TIMEOUT`) so a call's outcome can be classified.
- **`packages/core`:** `Role.TENANT_ADMIN`; `RolesGuard` deny-by-default for that role; `@AnySignedIn()` marker used by `GET /auth/me`.
- **`packages/base`:** new `admin/` module (registry, audit service, call log service, `AdminController`); migration (`admin_audit`, `integration_call`, append-only triggers); seed adds Leo; decisioning and booking services wrap their external calls with the call recorder; the two switch controllers gain the role guard and audit.
- **`apps/api/test`:** new `integrations-console.spec.ts`; `credit-bureau.spec.ts`, `booking.spec.ts`, `decisioning.spec.ts` and any test that flips a mode now call as Leo or set the provider directly; `helpers.ts` truncates the two new tables on reset.
- **`apps/backoffice`:** `app/admin/` (layout and `integrations/page.tsx`), `components/admin/`, `lib/nav.ts`, `lib/api.ts`, `lib/types.ts`, `lib/config.ts` (Leo, role label), `app/actions.ts` (landing path, admin switch action), `components/app-sidebar.tsx`, `components/case/next-action-card.tsx`.
- **Docs:** CONTEXT.md assumptions and requirement checklist; `docs/AI_LOG.md`.
- **Sequencing:** build after `booking-workspace` merges (both edit the case page's booking actions). Conflicts are listed in `design.md`.
- **Out of scope:** sandbox and live modes, credentials vault, cost tracking and result caching (the prototype's Cost and Caching tabs), per-call payload logging, API clients and webhooks, real SSO, multi-tenancy. The `AmlScreening` adapter is `screening-simulator`; module flags, the tenant card and the users list are `tenant-settings`.

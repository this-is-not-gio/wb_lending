## Context
- `DecisioningService.decide` writes `DR-<ref>-01` and transitions the status inside one transaction under a pessimistic lock; a repeat returns the existing record.
- `RolesGuard` (`packages/core/src/guards.ts`): a route without `@Roles` is open to every signed-in role except `TENANT_ADMIN`, which is deny-by-default. Read routes `GET /applications` and `GET /applications/:id` have no role list. Not every write route names its roles: `POST /simulators/borrower/restructure-requests` (`restructuring.controller.ts:124`) is deliberately open to all staff. So a new role is **not** read-only by default; the guard must make it so.
- `screening-simulator` (aml, unmerged) adds `DecisionInput.screening?: ScreeningResult`.

## Goals / Non-Goals
**Goals:** F6 step 2 exactly as the PRD states: escalate, read-only, listed for Compliance.
**Non-Goals:** any compliance disposition or override; touching the engine; new application status.

## Decisions
1. **Escalate in the decide transaction.** After saving the record and transitioning, if `result.reasons` contains `KO_SANCTIONS`, insert an `aml_escalation` row and a `recordHistory` row (`from = to = DECLINED`, action "Escalated to Compliance (AML)", actor Decision engine). Same transaction, so a decline is never left without its escalation. *Alternative:* an async event/listener. Rejected: no event bus here, and atomicity is the point.
2. **Table `aml_escalation`** (migration `1766000000000-AmlEscalation`): `id uuid`, `application_id` **unique** FK, `decision_record_id`, `screening jsonb` (aml's `ScreeningResult`, or `{ status: 'OK', match: true }` from the snapshot's `sanctionsMatch` when absent), `reason_codes text[]`, `created_at`. Unique `application_id` makes the repeat path idempotent. Insert-only; no update/delete code path.
3. **Role: read-only enforced in `RolesGuard`.** `Role.COMPLIANCE` is allowed on a route only when (a) its `@Roles` list names `COMPLIANCE`, or (b) it is `@AnySignedIn`, or (c) it has no role list **and** the HTTP method is `GET`. Any non-GET route that does not name `COMPLIANCE` is 403, including routes added later. *Alternative:* add explicit roles to the borrower-simulator route. Rejected: fixes one route, not the next one. *Alternative:* a full allow-list like `TENANT_ADMIN`. Rejected: Compliance is "read-only access to every screen" (PRD §4), so all reads should stay open. A test enumerates every registered non-GET route (from the Nest router) and asserts 403 for Diane.
4. **Endpoint.** `ComplianceController` `GET /compliance/aml-escalations`, `@Roles(Role.COMPLIANCE)`, joins application and applicant, newest first. `GET /applications/:id` adds `amlEscalation` (or null) so the case page can show the marker to any reader.
5. **UI.** Nav group "Compliance" → "AML escalations" for `COMPLIANCE`; list page `/compliance/aml-escalations`; case marker component. `QUEUE_ROLE` unchanged (no Compliance-owned status), so Diane's "My queue" is empty; she uses the escalation list.
6. **Seed.** Diane Yu staff row. Existing sanctions cases are decided through the real path, so their escalations appear without extra seed rows; reserve `…06xx` for anything else.
7. **Dependency on aml.** Read `input.screening` as optional so the branch compiles on `main`; rebase onto `feat/screening-simulator` once aml commits; merge after aml.

## Risks / Trade-offs
- [Escalations pile up with no closure] → accepted: the PRD defines no disposition; recorded in CONTEXT Assumptions as a known gap.
- [Seed/decisioning tests count history rows] → update expected history for sanctions cases (+1 row).
- [Conflicts with aml in `decisioning.service.ts`] → keep the change to a small `escalateIfSanctioned(m, record, result)` call.

## Migration Plan
Additive table; no backfill (existing seeded declines are recreated on reseed). Rollback: drop the table and role usage.

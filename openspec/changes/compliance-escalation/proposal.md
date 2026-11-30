## Why
PRD flow F6 has two steps: (1) "AML screening returns a sanctions hit; the policy knockout auto-declines with reason codes" and (2) "The case is read-only and escalated to Compliance (Diane Yu) under AML escalations; the borrower sees a respectful decline without internal scores." Step 1 exists (`KO_SANCTIONS`). Step 2 does not: there is no Compliance role, no Diane Yu and no AML escalations list, so a sanctions decline is never handed to anyone (PRD LND-CMP-005 "case escalation to the bank's compliance team"; roles §4/§5.1 Compliance "Read-only access to every screen, plus the Compliance section"; LND-CMP-010 audit trail).

## What Changes
- **Escalation on sanctions decline:** when the automated decision declines with `KO_SANCTIONS` (alone or with other knockouts), the system records an AML escalation for the case in the same transaction and writes an activity-history row. The decline itself is unchanged: knockouts cannot be overridden (PRD §7.1).
- **Compliance role and user:** `COMPLIANCE` role; seeded Diane Yu (`00000000-0000-4000-8000-000000000010`, sign-in `WB-1010`). Read-only: may list and view applications and AML escalations; every mutating route refuses her (backend enforced).
- **API:** `GET /compliance/aml-escalations` (Compliance only) lists escalations with case reference, applicant, amount, screening result, reason codes and time.
- **Backoffice:** for Compliance a "Compliance" sidebar group with "AML escalations" (and Work queues read-only); the list screen; on an escalated case a read-only "Escalated to Compliance" marker with the screening result.
- **Borrower:** unchanged; `KO_SANCTIONS` borrower text already reveals no scores or watchlist detail.
- **Seed:** Ramon Cruz / Carlos Mendoza sanctions cases produce escalations through the real decide path; seed ids `…06xx` for any new rows.

**Dependency:** stores the screening result produced by `screening-simulator` (aml worktree, `feat/screening-simulator`): reads `DecisionInput.screening` when present, falls back to `applicant.sanctionsMatch`. Merge after aml.

## Capabilities
### New Capabilities
- `aml-escalation`: recording an escalation on a sanctions decline, the Compliance-only escalation list, and its backoffice screen and case marker.

### Modified Capabilities
- `staff-access`: Compliance role (read-only) and Diane Yu.
- `backoffice-ui`: Compliance navigation group.

## Impact
- `packages/core`: `Role.COMPLIANCE`.
- `packages/base`: new `compliance/` module (entity, service, controller); `DecisioningService.decide` inserts the escalation in its transaction; migration `1766000000000-AmlEscalation`; seed (Diane).
- `apps/api/test`: `aml-escalation.spec.ts`; role tests for Compliance.
- `apps/backoffice`: roles, nav, `/compliance/aml-escalations` page, case marker, sign-in picker.
- **Out of scope:** any Compliance action on an escalation (acknowledge, disposition, clear, reverse); the PRD defines none. Also STR/SAR filing, PEP and adverse media, real screening, screening before disbursement, the other Compliance screens (CMP-001…011 beyond AML escalations).

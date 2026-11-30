## 0. Dependency

- [x] 0.1 When aml (`feat/screening-simulator`) has committed, rebase onto it (or onto `main` after it merges). Verify: `pnpm -r typecheck` passes.

## 1. Contracts and data

- [x] 1.1 Add `Role.COMPLIANCE` (`packages/core/src/roles.ts`). Verify: typecheck.
- [x] 1.3 `RolesGuard`: Compliance allowed only on routes naming it, `@AnySignedIn`, or role-less `GET`. Unit tests in `guards.spec.ts`, including "Routes added later stay closed" (a test-only role-less POST route → 403 for Compliance, 2xx for a loan officer).
- [x] 1.2 Migration `1766000000000-AmlEscalation` (unique `application_id`) and `AmlEscalation` entity. Verify: migration run, revert, re-run on a UTF8 worktree DB.

## 2. Escalation on decide

- [x] 2.1 `escalateIfSanctioned` called inside `DecisioningService.decide`'s transaction (row + history). API tests: "F6 Ramon Cruz is escalated", "Several knockouts still escalate once", "Other declines are not escalated", "Deciding twice does not duplicate".
- [x] 2.2 Screening captured from `input.screening` or fallback. Unit test both branches. API test: "Escalation and decline commit together" (force the insert to throw; assert rollback).

## 3. API

- [x] 3.1 `GET /compliance/aml-escalations` (`@Roles(Role.COMPLIANCE)`). Tests: "Diane lists escalations", "Other roles refused".
- [x] 3.2 `GET /applications/:id` includes `amlEscalation`. Test: escalated vs non-escalated case.
- [x] 3.3 No mutating routes for escalations. Test: "No mutating route".
- [x] 3.4 Seed Diane Yu (`…0010`); sign-in list includes her. Tests: "Sign in as Diane", "Compliance can read cases", "Compliance cannot change anything": enumerate every registered non-GET route from the Nest router and assert 403 for Diane (must include `POST /simulators/borrower/restructure-requests`).
- [x] 3.5 Borrower text unchanged. Test: "Borrower sees no internal detail".

## 4. Backoffice

- [x] 4.1 Role, nav group. Tests: "Diane's nav", "AML escalations is active", "Others have no Compliance group".
- [x] 4.2 `/compliance/aml-escalations` page and case marker. Test: "Diane opens a case from the list" (marker shown, no actions).
- [x] 4.3 Account picker lists Diane. Verify in `pnpm preview` (:4000): sign in `WB-1010`, open AML escalations, open Ramon's case.

## 5. Docs and gate

- [x] 5.1 `docs/CONTEXT.md`: seeded staff adds Diane; remove compliance from "out of MVP scope"; F6 description; Assumptions "PRD defines no Compliance disposition; escalations are view-only" and "Compliance is read-only by guard: role-less GET allowed, every other route must name it". `docs/AI_LOG.md`: brief over-scoped F6 (clear/confirm) and was corrected against the PRD. Verify: diff.
- [x] 5.2 `pnpm test`, `pnpm -r typecheck`, `openspec validate compliance-escalation` green.

## Workflow follow-up

- Merge after `screening-simulator`; archive and sync `staff-access`, `backoffice-ui`, new `aml-escalation`.

# Tasks

## 1. Contracts
- [x] 1.1 Move `Grade` to `packages/core`, re-export from `decisioning/engine/types` (D10) — verify: build, engine tests pass.
- [x] 1.2 Recommendation reason codes with staff text (D7) — verify: unit test lists the codes.
- [x] 1.3 Problem-details mapping: `MakerCheckerError` → 403 `/problems/maker-checker`, `RangeError` → 422 (D9) — verify: unit test of the filter.

## 2. Data
- [x] 2.1 Migration: `review_action` table + append-only trigger, `PENDING_APPROVAL` in the status CHECK, approved-terms columns — verify: e2e "Database rejects review edits".
- [x] 2.2 `ReviewAction` entity, `ApplicationStatus.PENDING_APPROVAL` — verify: build.

## 3. Recommendation
- [x] 3.1 `ReviewService.recommend`: row lock, status check, shared product validator, counter ≤ requested, reason rules, `transition()` — verify: e2e "F2 counter-offer", "Reason code required", "Other needs a note", "Counter-offer outside product limits", "Counter-offer above requested amount", "Recommendation on wrong status".
- [x] 3.2 `POST /applications/:id/recommendation`, officer only — verify: e2e "Only officers recommend".

## 4. Approval
- [x] 4.1 `ReviewService.act` APPROVE/DECLINE/RETURN: row lock, approved terms, `transition()` — verify: e2e "F2 approval of the counter-offer", "Decline", "Return to officer", "Return needs a note", "Approval on wrong status", "Two approvals at once".
- [x] 4.2 Authority via `canApprove`; refusal is 403 with reason and hint, nothing written — verify: e2e "Above authority", "Grade not allowed", "Approval of an ungraded referral", "Ungraded referral can be declined", "Within authority".
- [x] 4.3 Maker-checker via `assertMakerChecker` — verify: e2e "Recommender cannot approve".
- [x] 4.4 `POST /applications/:id/approval`, approver only — verify: e2e "Only approvers act".

## 5. Case view
- [x] 5.1 `GET /applications/:id` adds `approvedTerms` and `reviewActions` — verify: e2e "Auto-approved F1", "Not approved", "F2 history", "Pending approval filter".
- [x] 5.2 Backoffice review panel, `PENDING_APPROVAL` status, refusal messages — verify: Vitest for the refusal message and the counter-offer preview; component/unit test (Vitest, not e2e) for "Blocked approval shown"; manual: run F2 end to end (Paolo counter-offers, Rina approves).

## 6. Docs
- [x] 6.1 CONTEXT Assumptions: reason required for every referred-case recommendation; authority breach only reachable by lowering the limit; grade D/E block kept but unreachable (D/E never refer); ungraded `BUREAU_UNAVAILABLE` referral cannot be approved (`NO_GRADE`); counter ≤ requested. Tick the Referral review checkboxes when done.
- [x] 6.2 AI_LOG row for any verifier finding fixed.

# Design

## Context
`decisioning` leaves cases `APPROVED`, `REFERRED` or `DECLINED`, each with a decision record holding the grade. `decision-engine` already has the pure `canApprove(staff, amount, grade)`, `assertMakerChecker(maker, checker)` and `price()`. This change wires them to two endpoints.

## Decisions

### D1. State machine
`REFERRED` → (recommend) → `PENDING_APPROVAL` → (approve) `APPROVED` | (decline) `DECLINED` | (return) `REFERRED`. Any other starting status gives 409 problem-details. Each move uses the foundation `transition()` helper, which writes the history row in the same transaction.

### D2. Row lock
Both endpoints take `SELECT … FOR UPDATE` on the application, check the status, write and commit. If two approvers act at once, one wins and the other gets 409.

### D3. Review actions are append-only
`review_action` table: `id`, `application_id`, `kind` (`RECOMMENDATION` | `APPROVAL`), `action` (`APPROVE` | `DECLINE` | `COUNTER_OFFER` | `RETURN`), `actor_id`, `reason_code` (null for approver actions), `note`, `amount_centavos`, `tenor_months`, `created_at`. A `BEFORE UPDATE OR DELETE` trigger rejects edits (same pattern as history). A return followed by a new recommendation adds rows; the latest recommendation is the live one.

### D4. Approved terms
On approval the application stores `approved_amount_centavos`, `approved_tenor_months` and `approved_grade`, copied from the live recommendation (requested terms for `APPROVE`, counter terms for `COUNTER_OFFER`) and the decision grade. A case auto-approved by `decisioning` has no review action, so `approvedTerms` is derived from its requested terms and decision grade. `approvedTerms.monthlyPaymentCentavos` comes from `price()` and is never stored.

### D5. Authority
The approver row (`approval_limit_centavos`, `allowed_grades`) is read inside the transaction and passed to `canApprove(staff, approvedAmount, decisionGrade)`. A refusal returns 403 problem-details with type `/problems/authority-breach`, `reason` and `hint`; nothing is written. Seeded data cannot breach (product max ₱500,000 is below Rina's ₱1,000,000, and grades D/E never refer), so the e2e tests lower Rina's limit or grades in the test DB. Recorded in CONTEXT Assumptions, together with CONTEXT's "grade D/E → blocked" note (kept by `canApprove`, but not reachable because D/E never refer).

### D5b. Ungraded referral
A `BUREAU_UNAVAILABLE` referral has a null grade, and `canApprove` needs one. The service checks first: no grade → 403 `/problems/authority-breach` with reason `NO_GRADE` and hint "Route to credit committee.", nothing written. Decline and return are allowed. Recorded in CONTEXT Assumptions.

### D6. Maker-checker
`assertMakerChecker(liveRecommendation.actorId, approver.id)` runs for APPROVE and DECLINE. Roles already keep officers off the approval endpoint, so this is a second guard that still holds if roles change. The e2e test covers it by inserting a recommendation whose actor is Rina.

### D7. Recommendation reason codes
`RR_THIN_FILE_MITIGATED`, `RR_INCOME_VERIFIED`, `RR_REDUCED_EXPOSURE`, `RR_GREY_ZONE_ACCEPTABLE`, `RR_POLICY_CONCERN`, `RR_OTHER` (note required), each with staff text, in `packages/base/review/reason-codes.ts`. Unknown codes give 422.

### D8. Counter-offer validation
Amount and tenor go through the same product-limit validator as create, in integer centavos. The counter amount must be at most the requested amount; a higher amount would be a new application.

### D9. Error mapping
A global filter in `packages/base`: `MakerCheckerError` → 403 `/problems/maker-checker`; `RangeError` from the engine or pricing → 422. This closes the reviewer's note on `decision-engine`.

### D10. `Grade` to core
`Grade` moves to `packages/core`; `decisioning/engine/types` re-exports it so no import breaks (reviewer nit on `decision-engine`).

## Risks
- `decisioning` is not merged yet. If its status names change, this change follows them.
- The approval endpoint returns 403 for both wrong role and authority breach; the problem `type` tells them apart.
- Archive order: foundation → decision-engine → decisioning → review-approval. The `loan-application` MODIFIED delta needs the earlier ones archived first (the validator reports this as INFO).
- `approvedTerms` is returned only while the case is `APPROVED`. When `booking` adds later statuses it must keep returning them (the `approved_*` columns stay set) or read those columns directly.

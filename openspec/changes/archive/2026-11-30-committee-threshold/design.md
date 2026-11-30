## Context
Committee routing (`CommitteeService.route`) exists and needs an approver. Authority is checked by `canApprove`.

## Decisions
1. **Threshold is a code constant** (`COMMITTEE_THRESHOLD_CENTAVOS` in `committee-policy.ts`), not tenant config. Fast to ship; moving it to tenant settings later is a one-line read. Recorded in CONTEXT Assumptions.
2. **Strictly greater than ₱1,000,000** goes to committee; exactly ₱1,000,000 stays with an approver (Rina's limit is ₱1,000,000 inclusive).
3. **Route on recommendation**, inside the same transaction: insert `ReviewAction` (RECOMMENDATION), insert `CommitteeCase` (routedBy = officer, reason `ABOVE_COMMITTEE_THRESHOLD`, note "Automatic: amount above ₱1,000,000 committee threshold", quorum and member count as today, excluding the recommending officer), then one transition `REFERRED → PENDING_COMMITTEE`. Extract the committee-case creation from `route()` into a shared helper so quorum and member-count checks stay in one place.
4. **Counter-offer amount counts**: the recommended amount, not the requested one, decides. A ₱1.2M request countered to ₱900,000 goes to an approver.
5. **Defence in depth**: `canApprove` returns `ABOVE_COMMITTEE_THRESHOLD` before the per-approver limit check.
6. If the committee lacks quorum members, the recommendation fails with 409 and nothing is saved.

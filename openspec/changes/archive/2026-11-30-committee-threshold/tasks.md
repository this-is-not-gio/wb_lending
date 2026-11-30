## 1. Policy
- [x] 1.1 `committee-policy.ts`: `COMMITTEE_THRESHOLD_CENTAVOS = peso(1_000_000)` and `needsCommittee(amount)` (strictly greater); unit tests at threshold, +1 centavo, below.
- [x] 1.2 `authority.ts`: `canApprove` returns `ABOVE_COMMITTEE_THRESHOLD` first; unit test with a ₱5M limit.

## 2. Routing (API)
- [x] 2.1 Extract committee-case creation (members, quorum check, insert) from `CommitteeService.route` into a shared helper.
- [x] 2.2 `ReviewService.recommend`: APPROVE/COUNTER_OFFER above threshold → helper with reason `ABOVE_COMMITTEE_THRESHOLD`, transition to `PENDING_COMMITTEE`; add `REASON_TEXT` "above committee threshold".
- [x] 2.3 `ReviewService.act` breach detail for `ABOVE_COMMITTEE_THRESHOLD`.
- [x] 2.4 API tests for every scenario in both spec deltas (credit-committee and approval-authority suites).

## 3. Seed
- [x] 3.1 Seed "Home loan" product (₱500,000–₱5,000,000, 12–240 months, auto-approve ₱0) and applicant Carmen Lagman, ₱4,500,000, ending `REFERRED`.

## 4. Backoffice
- [x] 4.1 Recommend form: note "Goes to credit committee (above ₱1,000,000)" when the amount is above the threshold; test.
- [x] 4.2 Committee screen shows the new reason text; test.

## 5. Docs
- [x] 5.1 `docs/CONTEXT.md` Assumptions: threshold ₱1,000,000, strictly greater, code constant. `docs/AI_LOG.md` entry.

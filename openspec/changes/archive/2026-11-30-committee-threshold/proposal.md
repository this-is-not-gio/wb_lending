## Why
Today a case reaches credit committee only when an approver tries to approve, is blocked, and routes it by hand. The bank's policy is that any loan above ₱1,000,000 is a committee decision (PRD WF-004, WF-010, flow F5), not a single approver's. No seeded product allows more than ₱500,000, so the committee path cannot be shown with a large loan.

## What Changes
- New policy constant: committee threshold ₱1,000,000.00 (100,000,000 centavos). Above it (strictly greater), no single approver may approve, whatever their limit.
- When the officer recommends APPROVE or COUNTER_OFFER on a REFERRED case and the recommended amount is above the threshold, the case goes straight to `PENDING_COMMITTEE` (skipping `PENDING_APPROVAL`). A committee case row is created with reason `ABOVE_COMMITTEE_THRESHOLD`, routed by the officer, with an automatic note.
- The approver approval path refuses amounts above the threshold with 403 `/problems/authority-breach` and reason `ABOVE_COMMITTEE_THRESHOLD`, so the rule holds in the backend even if a case reaches `PENDING_APPROVAL` some other way.
- A DECLINE recommendation above the threshold still goes to `PENDING_APPROVAL` (nothing to approve).
- Seed: a "Home loan" product (₱500,000–₱5,000,000, 12–240 months, auto-approve limit ₱0 so it is always referred) and one applicant, Carmen Lagman, who applies for ₱4,500,000 and lands REFERRED.
- Backoffice: the case page shows "Goes to credit committee (above ₱1,000,000)" on the recommend form when the amount is above the threshold, and the committee screen lists the case with reason "above committee threshold".

## Capabilities
### Modified Capabilities
- `credit-committee`: automatic routing above the threshold.
- `approval-authority`: the threshold caps every approver's authority.

## Impact
- `packages/base/src/review/committee/committee-policy.ts`, `committee.service.ts`, `review.service.ts`, `authority/authority.ts`, seed, backoffice case page and committee screen.
- No migration: `committee_case.reason` is varchar.

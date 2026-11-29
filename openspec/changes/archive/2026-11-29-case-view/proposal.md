## Why
The case page is where every demo flow happens: an officer reviews a referral, an approver approves, loan ops books. Today it opens with a reference number and a stack of fact tables. The prototype's case screen reads as a credit file instead: who applied and for what, where the case is in its lifecycle, why the engine decided what it did, and what to do next. We replicate its structure and cards now, then refine each card's look in later changes.

## What Changes
- **Header:** the applicant's name as the title. A sub-line with: product name · amount over tenor; created time; application reference (mono); product config version. On the right: the status badge and a **Decision record** button.
- **Stage tracker** under the header: Submitted → Decision → Review → Approval → Booking → Pending checker → Disbursed, with done/current marked; declined cases show the stages reached then "Declined".
- **Outcome banner:** "Auto-approved", "Referred to human review" (with the referral reasons) or "Auto-declined" (with the decline reasons).
- **Two-column body, replicating the prototype's cards with our data:**
  - Left: **Decision summary** (big score, grade tile, score scale with the band thresholds, PD, scorecard and rule-set versions, top reasons as chips); **Policy rule results** (pass/fail icon, rule, value vs threshold); **Credit bureau** and **Relationship** side by side; **Checks** table (check, provider, result); **Review** (recommendations and approvals, from today's review panel); **Loan account** (booking result, schedule, disbursement, from today's booking panel).
  - Right: **Next action** (the role- and status-specific actions that exist today: recommend, approve/decline/return, prepare booking, check booking, retry); **Documents** (empty state: no documents are captured in the MVP); **Activity history** (newest first, who · what · when).
- **Decision record** opens in a side sheet: every stored field of the immutable record, including the input snapshot and versions.
- No backend change. All data already comes from `GET /applications/:id`. Every existing action, form and permission check keeps working exactly as now.

## Capabilities
### New Capabilities
- `case-view`: the case page layout, header, stage tracker, cards and decision record sheet.

### Modified Capabilities
_None._ Review and booking behaviour (`referral-review`, `approval-authority`, `loan-booking`) is unchanged; only where it is shown moves.

## Impact
- `apps/backoffice/src/app/cases/[id]/`: `page.tsx` rewritten; `decision-panel.tsx`, `review-panel.tsx`, `booking-panel.tsx` split into cards under `src/components/case/`.
- New pure helpers in `src/lib/` (stage tracker, checks, banner text) with Vitest tests.
- Independent of `work-queues` (different files). The header SLA chip is left out here because the SLA fields arrive with `work-queues`; it is added when both have merged.

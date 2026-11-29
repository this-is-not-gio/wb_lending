## Why
The PRD puts credit committee in Phase 1 (LND-WF-010, flow F5; approval matrix LND-WF-004; persona "Approver (including credit committee)"): a case that exceeds an individual approver's authority is decided by committee members who vote, with quorum tracked, conditions recorded and minutes generated on the case. Our backend already blocks such approvals with the hint "Route to credit committee." (`approval-authority`), but there is no committee, so a blocked case is a dead end.

That dead end is reachable today: when the credit bureau is down the case is referred with no score or grade, and Rina's approval is refused with `NO_GRADE`. Nobody can approve it. Amount and grade breaches are not reachable with seeded data (PL max ₱500,000 < ₱1,000,000 limit; grades D/E are auto-declined), but stay covered by the same path.

The PRD does not define committee thresholds, membership or quorum (`docs/CONTEXT.md` gap). This change makes the MVP choice explicit: **the committee decides cases an approver is not allowed to approve**, with three designated approvers and a quorum of two approvals.

## What Changes
- **Route to committee (backend):** on a `PENDING_APPROVAL` case, an approver whose own approval is blocked (`ABOVE_AUTHORITY`, `GRADE_NOT_ALLOWED` or `NO_GRADE`) can route it to committee with a note. The case moves to a new status `PENDING_COMMITTEE`. Routing a case the approver could approve is refused (422).
- **Committee members:** approvers flagged as committee members. Seed adds two synthetic approvers, Jose Santos and Maria Villareal, next to Rina Aquino (all three are members). Quorum: 2 approvals.
- **Voting:** each member votes once: Approve, Approve with conditions (conditions text required) or Decline (note required). Votes are append-only. Non-members and the officer who prepared the recommendation cannot vote.
- **Resolution:** 2 approvals → `APPROVED` with the recommended terms; once quorum can no longer be reached → `DECLINED`. A resolution row stores the outcome, the conditions and generated minutes. Every route, vote and resolution writes activity history.
- **Read side:** `GET /applications/:id` returns `committee` (routing, members and votes, quorum, resolution). `GET /committee` (approvers) returns the agenda.
- **Credit committee screen (`/committee`):** agenda table; committee pack (request, monthly repayment, score/grade or "No score: credit bureau unavailable", referral triggers, officer recommendation, routing note); votes card with progress, members and vote actions; minutes once resolved. Sidebar entry for approvers.
- **Case page:** the approver's blocked-approval message offers "Route to committee"; a `PENDING_COMMITTEE` case shows the vote count and "Open committee".

## Capabilities
### New Capabilities
- `credit-committee`: routing, membership, voting, quorum, resolution and minutes, the committee screen.

### Modified Capabilities
- `approval-authority`: the breach hint now leads to a working route; `NO_GRADE` is a breach reason that can be routed. `NOT_APPROVER` keeps its own hint ("Only an approver can approve."), matching the code.
- `work-queues`: `PENDING_COMMITTEE` SLA 48h, owner Credit committee; in the approver's My queue.
- `loan-application`: `PENDING_COMMITTEE` in the status filter.
- `backoffice-ui`: Credit committee in the sidebar for approvers.
- `referral-review`: a committee outcome is an approval review action (actor = member whose vote resolved it).

## Impact
- `packages/base/src/review/`: committee service, controller, entities (`committee_vote`, `committee_resolution`), quorum policy; migration adds `PENDING_COMMITTEE` to the status CHECK, `staff.committee_member`, the two tables with append-only triggers.
- `packages/base/src/seed/seed.ts`: Jose Santos and Maria Villareal; a demo case waiting for approval with no grade (bureau outage).
- `packages/base/src/application/`: `get` returns `committee`; SLA entry for `PENDING_COMMITTEE`.
- `apps/api/test/credit-committee.spec.ts`.
- `apps/backoffice`: `app/committee/`, `components/committee/`, `lib/nav.ts`, `lib/queues.ts`, `lib/stages.ts`, `lib/status.ts`, case page Next action card.
- **Sequencing:** touches `next-action-card.tsx` and `lib/nav.ts`, which `booking-workspace` also changes. Build after `booking-workspace` is merged.
- **Out of scope:** home loans, collateral, appraisal and LTV (F5's secured part); head-of-credit L2 level; related-party and policy-exception flags; tracking conditions after approval (they are recorded and shown, not enforced at booking); committee pack authoring by the officer; meeting scheduling; changing terms in committee (committee approves or declines the recommended terms).

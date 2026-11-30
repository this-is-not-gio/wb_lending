## 0. Preconditions
- [x] 0.1 Confirm `booking-workspace` is merged into main; merge main into this branch. Stop and report if it is not

## 1. Contracts and pure rules
- [x] 1.1 `packages/base/src/review/committee/committee-policy.ts`: `QUORUM = 2` and `resolve()` (design 3) with unit tests: approve at 2 approvals, conditions count as approval, decline when quorum is out of reach, pending otherwise
- [x] 1.2 `committee-minutes.ts`: `committeeMinutes()` (design 7) with unit tests: lists every vote and condition, quorum, grade E note for a no-grade case
- [x] 1.3 Response types for `committee` and the agenda (design 8) in the backoffice `lib/types.ts`

## 2. Data
- [x] 2.1 Migration: `PENDING_COMMITTEE` in the status CHECK; `staff.committee_member`; `committee_case`, `committee_vote` (unique application+member), `committee_resolution`, append-only triggers on vote and resolution — verify: e2e "Votes cannot be edited"
- [x] 2.2 Entities, `ApplicationStatus.PENDING_COMMITTEE`, SLA entry (design 9); fix every `Record<ApplicationStatus,…>` map; SLA unit test "Committee SLA" (work-queues delta) — verify: build
- [x] 2.3 Seed: Jose Santos and Maria Villareal (approvers, members), Rina as member; demo no-grade case in `PENDING_APPROVAL` (design 13); sign-in lists the new approvers

## 3. API
- [x] 3.1 `POST /applications/:id/committee` route (design 1)
- [x] 3.2 `POST /applications/:id/committee/votes` with resolution in the same transaction (design 4, 5, 6); map unique violation to 409 and non-member to 403
- [x] 3.3 `ApplicationService.get` returns `committee`; `GET /committee` agenda for approvers (design 8); register in the review module

## 4. API tests (`apps/api/test/credit-committee.spec.ts`)
- [x] 4.1 Route: "Bureau outage case routed", "Within authority is not routed", "Above authority routed" (lower Rina's limit in the test), "Only approvers route", "Routing needs a note", "Only pending approval cases are routed"
- [x] 4.2 Vote: "Member votes", "One vote per member", "Conditions and decline need text", "Non-members cannot vote", "Votes cannot be edited" (vote and resolution tables), "Recommending officer cannot vote", "No vote outside committee"
- [x] 4.3 Resolution: "Quorum reached" (status, approved terms, grade E, minutes), "Quorum out of reach", "Approved by committee can be booked" (prepare + confirm, grade E rate), activity history rows for route, votes and resolution; referral-review "Committee outcome in the review trail"; status filter accepts `PENDING_COMMITTEE`
- [x] 4.4 Read: `committee` on the case; "Agenda for approvers"; "Agenda refused to other roles"
- [x] 4.5 `approval-authority`: Scenario "No grade" (existing review tests keep passing)

## 5. Backoffice
- [x] 5.1 Status maps: `queues.ts`, `stages.ts`, `status.ts` (design 9); `lib/api.ts` `getCommitteeAgenda()`; server actions `routeToCommittee`, `castVote`
- [x] 5.2 `lib/nav.ts` "Credit committee" for approvers (design 12) and sidebar icon
- [x] 5.3 `components/committee/committee-pack-card.tsx`, `votes-card.tsx`, `minutes-card.tsx`; `app/committee/page.tsx` (design 10)
- [x] 5.4 `next-action-card.tsx`: "Route to committee" on a breach; `PENDING_COMMITTEE` summary and link (design 11)

## 6. UI tests (Vitest, API and actions mocked)
- [x] 6.1 `lib/nav.test.ts`: "Approver sees Credit committee"; status maps for `PENDING_COMMITTEE`; work-queue test "My queue per role" and "Committee case in the approver queue"
- [x] 6.2 `app/committee/page.test.tsx`: "Member votes from the screen", "Voted member sees no actions", "Minutes shown after resolution", "Nothing on the agenda"
- [x] 6.3 `next-action-card.test.tsx`: "Blocked approval offers routing", "Waiting case on the case page"

## 7. Verify
- [x] 7.1 `pnpm test` and `pnpm build` pass
- [x] 7.2 Manual with API and backoffice: bureau `OUTAGE` → new application referred → Paolo recommends approval → Rina blocked (`NO_GRADE`) → Route to committee → Jose approves with conditions → Maria approves → case `APPROVED` grade E with minutes → Marco prepares, Ella confirms → disbursed. Paolo, Marco and Ella do not see Credit committee and get 403 on `/committee`
- [x] 7.3 `docs/CONTEXT.md` Assumptions: committee trigger, membership and quorum 2 of 3, no-grade priced at grade E, conditions recorded not enforced; replace the "there is no committee workflow" note. `docs/AI_LOG.md`: PRD leaves committee thresholds open; MVP trigger chosen

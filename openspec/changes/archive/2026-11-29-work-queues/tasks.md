## 1. SLA policy (backend)
- [x] 1.1 Confirm every status the API can set (grep `transition(` callers and the status CHECK constraint). Add `packages/base/src/application/sla.ts` with `SLA_POLICY` (design decision 1; any extra status added as open or closed, and the design table updated) and `slaFor(status, stageEnteredAt, now)`
- [x] 1.2 Add `sla.spec.ts` (Jest) covering every Scenario in "Stage SLA policy": on track, the 120/121-minute boundary, breached, the exactly-2×-target boundary, way past, closed statuses, clock restarts on a new status (REFERRED 10h then PENDING_APPROVAL 1h ago → 3h left, ON_TRACK), an unknown status treated as closed

## 2. List fields (backend)
- [x] 2.1 In `application.service.ts` `list`, add one grouped subquery for stage entry time (max `activity_history.created_at` where `to_status` = current status, fallback `created_at`) and a join to `decision_record` for `grade` and `reasons`. No N+1 queries
- [x] 2.2 Extend `ApplicationView` with `grade`, `reason` (first reason's label from `packages/base/src/decisioning/engine/reason-codes.ts`), `owner`, `stageEnteredAt`, `slaDueAt`, `slaMinutesLeft`, `slaState`, computed with `slaFor(…, new Date())`. Keep existing fields, order and filters
- [x] 2.3 Extend the e2e list tests (`apps/api/test/loan-application.spec.ts` or `application-search.spec.ts`) for the three "Queue fields" Scenarios: Joel's referred row, the declined row's nulls, and stage entry after a recommendation moves a case to `PENDING_APPROVAL`

## 3. Demo seed
- [x] 3.1 Per design decision 9: add optional `at?: Date` to `transition()`/`recordHistory()`, thread `opts?: { at?: Date }` through `ApplicationService.create` and its decision call (no controller/DTO exposure), and have `seedDemoCases` create each case at its offset (Joel 3h, Ana 9h, Ramon 20h, Liza 7h, Maria 2h ago, Carlos now). Never UPDATE `activity_history`. Keep it idempotent (it only runs when no applications exist)
- [x] 3.1a Add an e2e/seed test: after seeding, list applications and assert SLA states Joel ON_TRACK, Ana BREACHED, Ramon WAY_PAST, Liza DUE_SOON, Maria ON_TRACK, Carlos null; and that `POST /applications` ignores any `at` field in the body (history time is server time)
- [x] 3.2 Add a line to `docs/CONTEXT.md` → Assumptions: SLA targets and owners (the table), wall-clock hours (no business calendar), and that the demo seed backdates stage entry so every SLA state is visible
- [x] 3.3 Check that existing e2e tests still pass with the backdated seed

## 4. Backoffice data helpers
- [x] 4.1 Extend the backoffice `ApplicationSummary` type in `src/lib/types.ts` with the new fields
- [x] 4.2 Add `src/lib/queues.ts`: `QUEUE_ROLE` (status → acting role, mirroring the API table), `queueTabs(rows, role)` → `{ mine, open, closed, all }` lists, `kpis(rows)` → `{ breached, dueSoon, wayPast, total }`, and `slaLabel(minutesLeft, state)` → `{ text, tone }` (floor hours left, ceil hours over, minutes under one hour)
- [x] 4.3 Add `src/lib/queues.test.ts`: My queue per role (all four), tab partitions, KPI counts (breached includes way past), `slaLabel` exact outputs: 300 → "5h left" ok; 121 → "2h left" ok; 120 → "2h left" warn; 45 → "45m left" warn; −60 → "1h over" bad; −61 → "2h over" bad; WAY_PAST → tone `critical` (red bold); null → "—"; plus a test that `QUEUE_ROLE` covers exactly the open statuses in `STATUSES`
- [x] 4.4 Add `src/lib/grade.ts` (A–E → tone) with a small test

## 5. Work queue screen
- [x] 5.1 Add `src/components/queue/kpi-card.tsx` and `queue-tabs.tsx` (Links to `?tab=` with count pills; active tab marked with `aria-current`)
- [x] 5.2 Add `src/components/queue/queue-row.tsx` (client): the row cells per design decision 6; click and Enter push `/cases/:id`; `tabIndex=0`, `role="link"`; the applicant name is also a `<Link>`
- [x] 5.3 Add `src/components/queue/grade-tile.tsx` and `sla-cell.tsx`
- [x] 5.4 Rewrite `src/app/cases/page.tsx`: one unfiltered `listApplications()` call; PageHeader "Work queues" with a role description and the officer's New application button; the 4 KPI cards; the tabs; the table with header `Applicant | Product | Amount | Status | Reason | Grade | SLA | Owner`; an empty state "Queue is clear". Remove the status dropdown
- [x] 5.5 Change `navItems` to label `/cases` "Work queues" and update `nav.test.ts` and `app-sidebar.test.tsx`
- [x] 5.6 Add `src/components/queue/queue-row.test.tsx` (`// @vitest-environment jsdom`, `next/navigation` mocked): cells render in column order for a referred row; click and Enter call `push('/cases/<id>')`; a closed row shows "—" for SLA; the Owner cell shows the creating officer
- [x] 5.7 Add `src/app/cases/page.test.tsx`: mock `@/lib/api`, render the async page with react-dom/server, and assert the four KPI values, the tab counts, that the tabs link to `?tab=mine|open|closed|all`, that `?tab=` selects which rows show with `mine` as the default when absent or invalid, the column header order, and "Queue is clear" on an empty tab

## 6. Verify
- [x] 6.1 `pnpm --filter @wb-lending/base test`, the api e2e tests, and `pnpm --filter @wb-lending/backoffice test` and `build` all pass
- [x] 6.2 Manual: re-seed, sign in as each of the four roles, and check:
  - the KPI cards show non-zero breached, due soon and way past;
  - My queue contents per role, and the tab counts;
  - the columns, grade tiles and SLA colours;
  - clicking a row and pressing Enter on a focused row open the case;
  - the sidebar says Work queues.
- [x] 6.3 Add a `docs/AI_LOG.md` entry: seed backdating at insert time instead of updating append-only history (caught by the proposal verifier), plus any SLA boundary choices

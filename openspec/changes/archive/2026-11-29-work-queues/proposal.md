## Why
The case list is a plain table sorted by date. Staff can't see what needs their action, or what is late. The prototype's "Work queues" screen answers both: KPI cards for SLA risk, tabs with counts, and rows that open the case. This is the first screen in the Demo Day video after sign-in, so it should look like an operations console, not a database table.

## What Changes
- **Stage SLA, computed by the backend.** Each open status has a target time (in hours) and an owner queue. The API works out when the case entered its current status (from activity history), its due time, and an SLA state: `ON_TRACK`, `DUE_SOON` (2 hours or less left), `BREACHED`, or `WAY_PAST` (overdue by more than the stage's own SLA). Closed statuses have no SLA.
- **Richer list rows.** `GET /applications` adds `grade`, `reason` (label of the first decision reason), `owner` (the queue that owns the current status), `officer` (name and role of the officer who created the case, shown in the Owner column), `stageEnteredAt`, `slaDueAt` and `slaState` to each row. Existing fields are unchanged.
- **"Cases" becomes "Work queues"** (same `/cases` route), with:
  - Four KPI cards: **Breached SLA**, **Due within 2 hours**, **Way past SLA**, **Total applications**.
  - Tabs with counts: **My queue** (statuses my role acts on, the default), **All open**, **Closed**, **All**. The tab is in the URL (`?tab=`).
  - Table columns in the prototype's order: **Applicant | Product | Amount | Status | Reason | Grade | SLA | Owner**, styled like the prototype rows.
  - The whole row opens the case page (mouse and keyboard).
- **Demo seed backdates stage entry** for some demo cases, so every SLA state appears in the demo.
- The status dropdown filter is removed; tabs replace it.

## Capabilities
### New Capabilities
- `work-queues`: stage SLA and owner rules, and the queue screen.

### Modified Capabilities
- `loan-application`: the list response gains queue fields.
- `backoffice-ui`: the sidebar label "Cases" becomes "Work queues".

## Impact
- `packages/base`: a new pure `sla.ts` (with Jest tests); `application.service.ts` list view; demo seed.
- `apps/backoffice`: `cases/page.tsx` rewritten; new queue components and helpers with Vitest tests; `lib/nav.ts` label.
- No migration and no new endpoint. Permissions are unchanged: all four roles can still list all applications.

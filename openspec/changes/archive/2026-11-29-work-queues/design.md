## Context
- `GET /applications` (`packages/base/src/application/application.service.ts` `list`) returns `ApplicationView` rows: reference, status, amount, tenor, applicant, product, createdAt. It has `status` and `q` filters.
- Every status change goes through `transition()` and writes an `activity_history` row (from → to, timestamp). The latest row whose `to` equals the current status gives the time the case entered that status.
- `decision_record` holds `grade` and `reasons` (reason codes) per application.
- The backoffice `cases/page.tsx` is a server component with a status dropdown and a plain table.
- Prototype reference (Work queues screen): KPI cards, count tabs, columns Applicant | Product | Amount | Stage | Reason | Grade | SLA plus Owner; SLA shown as "Nh left" (green), "Nh left" amber at 2h or less, "Nh over" red.

## Goals / Non-Goals
**Goals:** a queue screen that shows what needs action and what is late; SLA rules that live in the backend and are tested; a demo seed that shows every SLA state.

**Non-Goals:**
- Assigning cases to named people, picking from a queue, or teams. The `owner` field is the queue (role) and drives the SLA policy; the Owner column on screen shows the creating officer (`officer`: name and role) instead, decided at click-test.
- Business-hours or holiday calendars (PLT-005). SLA uses wall-clock hours.
- Escalation actions or notifications on breach (WF-003 alerts).
- A separate SLA watch screen.
- Configurable SLA targets (they are constants for now; a later config change can move them).

## Decisions
1. **SLA policy is one pure module**, `packages/base/src/application/sla.ts`:
   - `SLA_POLICY: Record<status, { hours: number; owner: string; role: Role } | null>`:

     | Status | Target | Owner label | Acting role |
     |---|---|---|---|
     | SUBMITTED | 1h | Loan officers | LOAN_OFFICER |
     | REFERRED | 8h | Loan officers | LOAN_OFFICER |
     | PENDING_APPROVAL | 4h | Approvers | APPROVER |
     | APPROVED | 24h | Loan operations | LOAN_OPS |
     | PENDING_CHECKER | 4h | Ops supervisor | LOAN_OPS_SUPERVISOR |
     | DECLINED, DISBURSED (closed) | none | none | none |

     Any status the builder finds in the API that is not listed must be added (open with a target, or closed) and the table updated; an unknown status is treated as closed.
   - `slaFor(status, stageEnteredAt, now) → { dueAt, minutesLeft, state } | null`. States: `ON_TRACK` (more than 120 minutes left), `DUE_SOON` (0–120 minutes left, inclusive), `BREACHED` (overdue by up to the target), `WAY_PAST` (overdue by more than the target, i.e. elapsed > 2 × target). `now` is a parameter so tests are deterministic.
2. **Stage entry time** is read in the list query: for each application, the max `activity_history.created_at` where `to_status = application.status` (one grouped subquery, not N+1). If none is found (should not happen), fall back to `application.created_at`.
3. **List view additions** (`ApplicationView`, all optional for closed cases): `grade: string | null`, `reason: string | null` (the label of the first entry in `decision.reasons`, using the labels in `packages/base/src/decisioning/engine/reason-codes.ts`; null if no decision), `owner: string | null`, `stageEnteredAt`, `slaDueAt: string | null`, `slaMinutesLeft: number | null`, `slaState: … | null`. Computed in the service with `new Date()` at request time. Existing fields and filters are unchanged.
4. **"My queue" is a backoffice view**: rows whose `SLA_POLICY[status].role` equals the signed-in role. The backoffice mirrors the status→role map in `lib/queues.ts`; acting is still enforced by the API, so this is cosmetic. Tabs: `mine` (default), `open` (any status with an SLA), `closed`, `all`. Counts come from one unfiltered list call, so tab counts and KPI cards always agree.
5. **KPI cards** count across *all open* cases (not just my queue), matching the prototype's team view: Breached SLA = `BREACHED` + `WAY_PAST`; Due within 2 hours = `DUE_SOON`; Way past SLA = `WAY_PAST` (a subset of breached, shown separately); Total applications = all rows. Each card has a one-line hint (e.g. "Overdue in their current stage").
6. **Row styling** (shadcn tokens and Tailwind only, matching the prototype's look, not its CSS):
   - Applicant: initials Avatar, bold name, reference below in `Mono` small muted.
   - Product: product name, with tenor below in small muted text.
   - Amount: bold tabular peso amount (existing `formatCentavos`).
   - Status: existing `StatusBadge`.
   - Reason: small text, or a muted "—".
   - Grade: a small square tile with the letter, coloured A green → E red (`lib/grade.ts` tone map); "—" when none.
   - SLA: `Mono` small; green "Nh left", amber "Nh left" when DUE_SOON, red "Nh over" for breached, red bold "Nh over" for way past; "—" when closed. Hours are rounded toward the safer side (left: floor; over: ceil); under one hour shows minutes ("45m left").
   - Owner: the creating officer's initials tile, name, and role underneath.
   - Header: uppercase, small, letter-spaced, muted, on a slate background; rows have a hover background and a pointer.
7. **Row click opens the case.** A client `QueueRow` component uses `useRouter().push('/cases/:id')` on click and on Enter, with `tabIndex=0` and `role="link"`. The applicant name is also a real `<Link>` so it can be opened in a new tab.
8. **Tabs** use the shadcn Tabs look but are plain `<Link>`s to `?tab=…` (server-rendered, no client state). Each shows its count in a small mono pill.
9. **Seed backdating at insert time.** `activity_history` is append-only (ADR-0001 R7, trigger `activity_history_append_only`), so rows are never updated. Instead:
   - `transition()` / `recordHistory()` in `transition.ts` take an optional `at?: Date`, which sets the row's `created_at` (default: the database `now()`, as today).
   - The option is threaded as an optional `opts?: { at?: Date }` through `ApplicationService.create` and the decision call it makes. No controller or DTO passes it, so API clients can never set it; only `seedDemoCases` uses it.
   - The seed creates each demo case "as of" an offset, so both its SUBMITTED row and its decision row carry that time: Joel Reyes (REFERRED) 3h ago → on track; Ana Villanueva (REFERRED) 9h ago → breached; Ramon Cruz (REFERRED) 20h ago → way past; Liza Fernandez (REFERRED) 7h ago → due soon; Maria Santos (APPROVED) 2h ago → on track; Carlos Mendoza (DECLINED) now. `application.created_at` is set to the same time, so list ordering stays consistent.
   - Recorded in `docs/CONTEXT.md` Assumptions and `docs/AI_LOG.md` (the verifier caught the first draft's UPDATE).
10. **Nav label**: `navItems` returns "Work queues" for `/cases`; page title "Work queues" with a role-specific description (e.g. officer: "Referred cases waiting for your recommendation.").

## Risks / Trade-offs
- SLA states drift as time passes after seeding: a "due soon" case breaches an hour later. Acceptable; re-seeding resets it. → Note it in the demo script.
- Wall-clock SLA is simpler than business hours. → Listed in design notes as a deferral (PLT-005).
- Mirroring status→role in the backoffice duplicates the API map. → A unit test pins both to the same table.

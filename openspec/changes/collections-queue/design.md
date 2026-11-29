# Design

## Context
Booking (see `packages/base/src/booking/booking.entities.ts`) already creates a `loan_account` and its `installment` rows (due date, principal, interest, total). Nothing records payments, and there is no notion of lateness.

The existing simulators (`booking/simulators/simulators.ts`) are in-memory singletons that switch endpoints under `/simulators` control. Roles live in `packages/core/src/roles.ts` and are enforced by `@Roles()` with `RolesGuard`. Demo data comes from `packages/base/src/seed/seed.ts`. The backoffice sidebar is built by the pure function `apps/backoffice/src/lib/nav.ts`.

## Goals / Non-Goals

**Goals:**
- Make DPD, bucket and amounts pure functions of `(installments, businessDate)`, so they are unit tested without a database.
- Make the seeded F7 accounts show the same DPD whatever day the demo runs.
- Create the activity table now, so C2 can add manual contacts to it without a second schema change.

**Non-Goals:**
- Storing DPD or running a nightly batch job.
- Recording payments through an API (only the `paid_centavos` column, for seed and tests).
- Writing collection actions (C2 onward).

## Decisions

1. **DPD is computed on read rather than stored.** The queue loads the booked loans and their installments and computes rows in memory. At demo scale (tens of loans) this is cheap, and it means moving the clock takes effect at once. *Alternative:* a stored `dpd` column refreshed by a job. Rejected: the job adds a scheduler and the column goes stale whenever the clock changes.

2. **`installment.paid_centavos bigint NOT NULL DEFAULT 0`.** This is the smallest model that gives "fully paid" and "partly paid" meaning. Payments are not split into principal and interest. The outstanding principal is the principal of every installment not fully paid, which is good enough for the queue. C4 will re-amortise from the same figure.

3. **Business clock as a `BusinessClock` provider** in a new `clock/` folder under `packages/base`. It has `now(): Date`, `businessDate(): string` (YYYY-MM-DD in Asia/Manila) and `set(iso | null)`. The override is in memory, like the other simulator switches. The routes `GET/PUT /simulators/clock` go on a small `ClockController` under the same `simulators` tag, open to any authenticated staff member, as the existing bureau and core switches are. The Manila date is worked out with `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' })`, which needs no new dependency. Day differences are counted on date strings converted to UTC midnight, so daylight saving cannot affect them (Manila has none anyway).

4. **`collection_activity` table, append-only.** Columns:
   - `id`
   - `loan_account_id`
   - `channel` (`SMS` | `CALL`)
   - `outcome` (nullable)
   - `summary`
   - `automated bool`
   - `actor_id` (nullable for the system)
   - `occurred_at`

   C1 only reads it, and the seed inserts the automated reminders. C2 adds `POST` with its rules. *Alternative:* reuse `activity_history`. Rejected: that table is keyed to applications and records state changes, whereas contacts are events on a loan account.

5. **Seed dates are relative to the seed run.** `seedCollections(ds, today)` creates, for each borrower:
   - an applicant
   - a BOOKED application
   - a booking request
   - a loan account
   - a schedule whose first unpaid due date is `today − DPD`
   - one automated SMS reminder

   It reuses the existing amortisation helper for the schedule. The seed runs once per database, so DPD drifts by one day per real day. The clock override, or a reseed, is the demo's tool for this, as `docs/epics/collections.md` notes.

6. **The strategy table is a frozen constant in `collections/strategy.ts`,** covered by a test.

7. **Backoffice `/collections` is a server component** that fetches the summary and the queue in parallel and renders the KPI cards and the table, reusing the work-queues table styles. `navItems('COLLECTIONS')` returns only Collections, and the post-login redirect sends that role to `/collections`.

## Risks / Trade-offs
- [Seeded DPD drifts if the database is left for days] → reseed, or set the clock. Both are documented in CONTEXT.md assumptions.
- [In-memory clock resets when the API restarts] → acceptable for the demo, and it matches the existing simulator switches.
- [Loading every booked loan for each queue request] → fine at demo scale. A stored or indexed DPD is the known path if volume grows.
- [Adding `COLLECTIONS` to the `Role` enum could break exhaustive switches in the backoffice] → the compiler finds them, and task 1 covers them.

## Migration Plan
A single additive migration `1765000000000-CollectionsQueue`: add the column `installment.paid_centavos` (default 0) and create the table `collection_activity`. The `down` method drops both. Existing loans get `paid_centavos = 0`, which is correct, since no payments existed.

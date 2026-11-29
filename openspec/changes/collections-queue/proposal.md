# Proposal

## Why
PRD flow F7 (Collections) is in scope and must be demoable by Mon 30 Nov 2026 afternoon (see `docs/epics/collections.md`). F7 step 1 is the daily delinquency feed. Jun Ramos, the collections team lead, needs to see which booked loans are past due, how late each one is, and what to do next. Today a booked loan has a schedule, but nothing tracks lateness, and there is no collections role or screen. This slice (C1) is the base for contacts (C2), promises to pay (C3) and restructuring (C4).

## What Changes
- **Days past due (DPD), computed by the backend** from each loan's installment schedule and the amount paid on each installment, as of the business date. This stands in for core banking's daily feed (LND-CLX-001).
- **Delinquency buckets** of 1–30, 31–60, 61–90 and 90+ days (LND-CLX-001).
- **A fixed strategy table** maps each bucket to a next action, shown on each queue row. It is read-only, with no configuration screen (LND-CLX-002).
- **Seeded automated reminders**: the delinquent demo loans carry "SMS reminder sent · Automated" entries. Nothing is actually sent (LND-CLX-003).
- **Business clock simulator**: `GET/PUT /simulators/clock` lets the demo set the business date and time (Asia/Manila). Clearing the override returns to real time.
- **A new `COLLECTIONS` role** and demo staff member **Jun Ramos**, available on the sign-in screen.
- **`GET /collections/queue`** returns delinquent loans (DPD > 0), most late first. Each row has the borrower, account number, DPD, bucket, overdue amount, outstanding principal, next action and latest activity (LND-CLX-004).
- **`GET /collections/summary`** returns the loan count and overdue amount per bucket, with totals.
- **Backoffice**: a "Collections" sidebar item for the collections role. It opens a Delinquency overview (one KPI card per bucket) above the Collector queue table.
- **Demo seed**: four synthetic delinquent loans, with due dates set relative to the seed date:

  | Borrower | DPD |
  |---|---|
  | Teresa Villanueva | 34 |
  | Edwin Salazar | 12 |
  | Lorna Medina | 63 |
  | Arnel Pascual | 128 |

**Out of scope** for this change:
- Logging contacts and contact-hour rules (C2).
- Promises to pay (C3).
- Restructuring (C4).
- Write-off (C5).
- Agency assignment (LND-CLX-006, Phase 2).
- Repayment posting.
- Strategy configuration.
- Real reminders.
- Roll-rate reports.

## Capabilities

### New Capabilities
- `collections-queue`: DPD and bucket rules, the strategy table, the business clock, and the delinquency queue and summary.

### Modified Capabilities
- `staff-access`: adds the `COLLECTIONS` role and demo staff member Jun Ramos.
- `backoffice-ui`: shows "Collections" in the sidebar for the collections role, and sends that role to it after sign-in.

## Impact
- `packages/core`: `Role.COLLECTIONS`.
- `packages/base`:
  - A migration adding `installment.paid_centavos` (default 0) and a `collection_activity` table (append-only).
  - A new `collections/` module (pure `dpd.ts`, controller, service).
  - A clock simulator next to the existing simulators.
  - Seed additions: Jun Ramos, the delinquent loans and the automated reminder records.
- `apps/backoffice`: `/collections` page, nav entry, sign-in persona.
- No existing endpoint changes its response or its permissions.

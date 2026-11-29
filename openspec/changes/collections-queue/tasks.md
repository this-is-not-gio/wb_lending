# Tasks

## 1. Contracts and role
- [x] 1.1 Add `Role.COLLECTIONS` to `packages/core/src/roles.ts` and the backoffice `Role` type; fix any exhaustive switches the compiler flags
- [x] 1.2 Define shared response types `CollectionsQueueRow`, `CollectionsSummary` and `ClockState`, next to the existing API contract types

## 2. Pure collections rules
- [x] 2.1 `collections/dpd.ts`: `dpd(installments, businessDate)`, `bucket(dpd)`, `overdueCentavos(...)`, `outstandingPrincipalCentavos(...)`, all in integer centavos
- [x] 2.2 Tests for the scenarios "nothing due yet", "oldest unpaid drives DPD", "partly paid still unpaid", "paid installments skipped" and "due today is not late"
- [x] 2.3 Tests for bucket edges 1/30/31/60/61/90/91 and for DPD 0 having no bucket
- [x] 2.4 Tests for "overdue counts only installments already due" and "partial payment reduces overdue", and for outstanding principal leaving out fully paid installments
- [x] 2.5 `collections/strategy.ts` frozen table, plus a test that 34 DPD gives "Call and request promise to pay" and that all four buckets are mapped

## 3. Business clock
- [x] 3.1 `BusinessClock` provider (`now`, `businessDate` in Asia/Manila, `set`), with unit tests for the Manila date rollover (for example 2026-11-29T16:30Z gives 2026-11-30)
- [x] 3.2 `GET/PUT /simulators/clock` controller; validate ISO 8601 or `null`
- [x] 3.3 e2e tests: override moves DPD by 10 days; a `null` reset reports no override; "not-a-date" gives 400 with a problem-details body and leaves the clock unchanged; no token gives 401

## 4. Schema and seed
- [x] 4.1 Migration `CollectionsQueue`: `installment.paid_centavos bigint not null default 0`; append-only table `collection_activity`; working `down`
- [x] 4.2 Entities: `paidCentavos` on `InstallmentRow` (bigintCentavos transformer); `CollectionActivity` entity
- [x] 4.3 Seed: Jun Ramos (COLLECTIONS) with a fixed id in `SEED.staff`
- [x] 4.4 Seed: Teresa Villanueva (34), Edwin Salazar (12), Lorna Medina (63) and Arnel Pascual (128) as booked loans with schedules relative to the seed date, plus one automated SMS reminder each
- [x] 4.5 e2e test: Jun Ramos signs in with role COLLECTIONS; Jun Ramos gets 403 when creating an application

## 5. Collections API
- [x] 5.1 `CollectionsService.queue()` and `summary()` built on the pure rules and the business clock
- [x] 5.2 `GET /collections/queue` and `GET /collections/summary` with `@Roles(Role.COLLECTIONS)`; register the module
- [x] 5.3 e2e tests: current loans excluded; seeded order 128/63/34/12; Teresa's latest activity is the automated SMS
- [x] 5.4 e2e tests: each of the four other roles gets 403 on the queue; approver gets 403 on the summary
- [x] 5.5 e2e test: the seeded summary has 1 loan per bucket and a total of 4, and, with the clock 30 days later, bucket 1-30 present with count 0 and overdue 0

## 6. Backoffice
- [x] 6.1 `navItems('COLLECTIONS')` returns only Collections; other roles unchanged; Vitest tests for both scenarios
- [x] 6.2 After sign-in, send COLLECTIONS to `/collections`; add Jun Ramos to the sign-in personas; update the login tests
- [x] 6.3 `/collections` page: four bucket KPI cards and the queue table (Borrower | Account | DPD | Bucket | Overdue | Next action | Last activity), with peso formatting from centavos
- [x] 6.4 Component test: the page renders four cards and Teresa Villanueva's row at 34 DPD in bucket 31-60

## 7. Docs and verification
- [x] 7.1 CONTEXT.md assumptions: DPD computed in-app from installments and the business date; clock open to all staff; seed dates relative to the seed date; the clock is a demo time control, not an external-service port, so the failure-switch rule (ADR 0001 R6) does not apply
- [x] 7.2 `docs/AI_LOG.md` entry for any non-obvious decision or correction made during the build
- [x] 7.3 `pnpm lint`, `pnpm test` and the API e2e suite all pass

## Workflow follow-up
- proposal-verifier → apply → spec-review → code-review → archive → draft PR

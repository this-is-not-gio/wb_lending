# Design

## Context
C1 and C2 provide:
- `CollectionsService` with `queue()`, `summary()`, `account(id)` and `logContact()`, all computed on read from `installment` and `paid_centavos` by the pure `dpd.ts` rules
- the in-memory `BusinessClock`
- the append-only `collection_activity` table, used for contacts
- `contact-rules.ts`
- `ProblemException` for 422 refusals

`activity_history` is keyed by `application_id`, and `loan_account.application_id` links a loan back to its application.

There is no repayment posting (the epic dropped it).

## Goals / Non-Goals

**Goals:**
- Pure, unit-tested promise rules.
- Status derived on read, so it never goes stale as the clock moves.
- Promises kept separate from contacts.

**Non-Goals:**
- Repayment posting.
- Cancelling or editing promises.
- Reminders.
- Partial "kept" states.

## Decisions

1. **A new append-only table `promise_to_pay`, separate from `collection_activity`.** The epic says recording a promise is not a contact. A separate table therefore keeps C2's contact count (all `collection_activity` rows on a Manila date) correct with no filter. Its columns:
   - `id` uuid
   - `loan_account_id`
   - `amount_centavos` bigint
   - `pay_by` date
   - `overdue_at_promise_centavos` bigint
   - `recorded_by` uuid (staff)
   - `recorded_at` timestamptz, set from the business clock

   The table is protected by the existing `forbid_history_change()` trigger. It has `CHECK (amount_centavos > 0)` and an index on `(loan_account_id, recorded_at desc)`.

2. **Status is derived, not stored.** It is computed by `promiseStatus({ amount, payBy, overdueAtPromise, overdueNow, businessDate })`:
   - KEPT if `overdueAtPromise − overdueNow ≥ amount`
   - else BROKEN if `payBy < businessDate`
   - else OPEN

   Storing the overdue amount when the promise is made lets KEPT be measured without payment dates, which we do not have. Moving the clock flips OPEN to BROKEN with no job.

   Trade-off: if new installments fall due, the overdue amount goes up and hides payments. This is acceptable for a 14-day promise window, and is recorded as an assumption.

3. **"One open promise" is enforced in the service under the C2 per-loan lock, not by a partial unique index.** The epic suggested a partial unique index, but the status is derived and is not a column, so an index cannot see it.

   `recordPromise` runs in a transaction:
   - `SELECT ... FOR UPDATE` on `loan_account`
   - load the latest promise and derive its status
   - apply `promiseRules`
   - insert the promise and the activity-history row

   Concurrent requests serialise on the lock, as `logContact` does.

4. **The rules are a pure module, `collections/promise-rules.ts`.** It contains `PROMISE_MAX_DAYS = 14` and `promiseRules({ dpd, overdue, amount, payBy, businessDate, latestStatus })`.

   Checks run in this order, and the first refusal wins:
   - not-delinquent
   - promise-open
   - promise-amount
   - promise-date

   Each refusal maps to the problem types `/problems/not-delinquent`, `/problems/promise-open`, `/problems/promise-amount` and `/problems/promise-date`. Date arithmetic is on `YYYY-MM-DD` strings in the Manila business date. Contact hours are not consulted.

5. **Activity history.** Write one `activity_history` row with the loan's `application_id`, action `PROMISE_RECORDED`, from `null` to `OPEN`, and the actor's name and role. KEPT and BROKEN are derived on read, not events, so they write no history rows. This is recorded as an assumption.

6. **Validation in the controller,** in the C2 style:
   - `amountCentavos` must be a safe positive-or-zero integer number. Zero passes shape validation and is refused by the rules with 422.
   - `payBy` must match `^\d{4}-\d{2}-\d{2}$` and be a real calendar date.

   Anything else gives 400.

7. **Response additions only.**
   - Queue rows gain `promise: { amountCentavos, payBy, status } | null` and `escalated: boolean`. The latest promises are loaded with one `DISTINCT ON (loan_account_id)` query.
   - The account view gains `promises: PromiseView[]`, newest first, with the recorder's name.

8. **Backoffice.**
   - A `PromisePanel` (server-rendered list with status badges) and a `RecordPromiseForm` client component. The form takes an amount in pesos, converts it to integer centavos with string parsing rather than float multiplication, and takes a date.
   - A server action posts the promise, calls `revalidatePath`, and returns the problem `detail` on a refusal.
   - The form is hidden when `promises[0]?.status === 'OPEN'`.
   - The queue gets an "Escalated" badge.

9. **Seed.** `seedLornaPromise(ds, today, staffId)` is idempotent and skips if Lorna's loan already has a promise. It inserts:
   - `recorded_at` = `today − 10` at 10:00 Manila
   - `pay_by` = `today − 3`
   - `amount` = the oldest unpaid installment's total
   - `overdue_at_promise` = the overdue amount as of `today − 10`

   It also writes the matching history row. On the seed date this promise is BROKEN.

## Risks / Trade-offs
- [New installments falling due can mask a payment toward KEPT] → we accept this for the MVP and record it in CONTEXT.md. A real build would use payment postings.
- [Lorna's seeded dates drift with the real date] → same mitigation as C1 and C2: set the clock to the seed date.
- [Peso-to-centavo parsing in the form] → string-based parsing, plus a unit test for "1,234.50" → 123450.

## Migration Plan
Add migration `PromiseToPay`: create the table, the CHECK constraint, the index and the history trigger. Its `down` drops the table.

# Design

## Context
C1 (`collections-queue`) added:
- `CollectionsService` (the queue and summary), computed on read from `installment` and `paid_centavos`
- the in-memory `BusinessClock`
- the append-only `collection_activity` table, protected by the `forbid_history_change()` trigger, with its columns for channel, outcome, summary, automated, actor and occurrence time
- the `COLLECTIONS` role and Jun Ramos
- the `/collections` backoffice page

Refusals with a problem type use `ProblemException(status, '/problems/<x>', detail, { reason, title })` from `@wb-lending/core`, rendered by `ProblemDetailsFilter`.

## Goals / Non-Goals

**Goals:**
- Pure, unit-tested contact rules: `contactRules(nowUtc, contactsOnDate, dpd)` gives `{ allowedNow, blockedReason, ... }`.
- One source of truth: the `POST` and the view's rules panel call the same function.
- No schema change.

**Non-Goals:**
- Real SMS sending.
- Configurable windows or limits.
- Editing contacts.
- Concurrency-proof limit enforcement beyond a per-loan lock (see Risks).

## Decisions

1. **Reuse `collection_activity` for manual contacts,** with no new `collection_contact` table. C1 created this table for that purpose (C1 D4), and the epic's `collection_contact` name is superseded. Manual rows have `automated = false` and `actor_id` set to the collector.

2. **The rules are a pure module, `collections/contact-rules.ts`.** It contains:
   - the constants `CONTACT_WINDOW = { start: '08:00', end: '20:00' }` and `DAILY_CONTACT_LIMIT = 3`
   - `manilaTime(date)` for the hours and minutes
   - `contactRules({ now, contactsToday, dpd })`

   The check order is not-delinquent, then hours, then limit, so the most basic reason is reported first. The window is half-open: 08:00 ≤ t < 20:00.

3. **"Today" is the Manila business date of the clock.** `contactsToday` counts the loan's activities whose `occurred_at`, converted to an Asia/Manila date, equals `clock.businessDate()`. This is done in SQL with `(occurred_at AT TIME ZONE 'Asia/Manila')::date = :businessDate`. Automated reminders count, because CMP-009 limits contacts the borrower receives, whatever their source.

4. **Serialise the limit check per loan.** `logContact` runs in a transaction and takes `SELECT ... FOR UPDATE` on the `loan_account` row before it counts and inserts. Two concurrent 3rd and 4th contacts therefore cannot both pass.

5. **Validation.** The body is validated in the controller, in the same style as the clock controller:
   - `channel` must be `CALL` or `SMS`
   - the outcome must be allowed for that channel
   - the note, if present, must be a string of at most 500 characters

   Anything else gives 400 through `BadRequestException`, which the filter renders as problem details. The summary is built as, for example, `"Call · Spoke: Will pay Friday"` or `"SMS sent"`.

6. **The view reuses the queue's per-loan computation.** Extract a private `rowFor(loan, schedule, latest)` helper, or build the view from `dpd`, `bucket`, `overdueCentavos`, `outstandingPrincipalCentavos` and `nextAction` directly. The DPD figure for a loan is then the same in the queue and in the view. Actor names come from a left join on the staff table.

7. **Backoffice.**
   - `/collections/[loanId]/page.tsx` is a server component that fetches the view.
   - The "Log contact" form is a small client component that posts through a server action. The action calls the API and calls `revalidatePath` on success. On a refusal, it returns the problem `detail` and `reason` to show inline.
   - The queue table's borrower cell becomes a `Link`.
   - Plain-language reasons:
     - `CONTACT_HOURS`: "Outside contact hours (8:00 AM–8:00 PM Manila)"
     - `CONTACT_LIMIT`: "Daily limit reached (n of 3)"
     - `NOT_DELINQUENT`: "Loan is current"

8. **Seed.** A new `seedEdwinContacts(ds, today, staffId)` runs after `seedCollections` and skips when Edwin's loan already has a manual contact. It inserts three manual contacts dated `today`, at 01:00Z, 02:00Z and 03:00Z (09:00, 10:00 and 11:00 Manila):
   - a `CALL` with outcome `NO_ANSWER`
   - an `SMS` with outcome `SMS_SENT`
   - a `CALL` with outcome `NO_ANSWER`

   With the C1 automated SMS on `today − 1`, Edwin is exactly at the limit on the seed date. Teresa's latest activity is unchanged, so the C1 queue tests stay green.

## Risks / Trade-offs
- [Seeded "today" contacts drift with the real date] → same mitigation as C1: set the clock to the seed date, or reseed. Add a note to the CONTEXT.md seed assumption.
- [Automated reminders counting toward the limit could surprise a collector] → the rules panel shows the count, including automated rows. Record this as an assumption.
- [The clock is in-memory and shared by all users] → acceptable for the demo, as in C1.

## Migration Plan
None. No schema change.

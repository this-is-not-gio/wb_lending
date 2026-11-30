# Proposal

## Why
C1 gave Jun Ramos a read-only queue of delinquent loans. F7 step 2 (see `docs/epics/collections.md`) has him open a loan from that queue and log a call or SMS. The contact rules must also stop him contacting a borrower outside the allowed hours or too often (LND-CLX-004, LND-CLX-007, CMP-009). Today nothing can be done on a loan, and nothing enforces the contact rules. This slice (C2) adds the loan collection view, contact logging and the backend-enforced rules. Promises to pay (C3) and restructuring (C4) build on this view.

## What Changes
- **`GET /collections/accounts/:id`** returns one loan's collection view:
  - borrower, account number, DPD, bucket, overdue amount, outstanding principal and next action (the same rules as the C1 queue)
  - the installment schedule, with the amount paid on each installment
  - every collection contact, newest first
  - the contact rules as of the business clock: whether a contact is allowed now, why not, contacts so far today, and the daily limit
- **`POST /collections/accounts/:id/contacts`** logs a manual contact with a channel (`CALL` | `SMS`), an outcome and an optional note. It is stored in the existing append-only `collection_activity` table, timed by the business clock and attributed to the signed-in collector.
- **Contact rules, enforced in the backend:**
  - Outside 08:00–20:00 Asia/Manila (by the business clock) the contact is refused with 422 `/problems/contact-hours`.
  - A 4th contact on the same loan on the same Manila business date is refused with 422 `/problems/contact-limit`. Automated reminders count toward the limit.
  - A loan that is not delinquent (DPD 0) is refused with 422 `/problems/not-delinquent`. An unknown loan gives 404.
  - A refused contact is not stored.
- **Only the `COLLECTIONS` role** may call both endpoints. Every other role gets 403.
- **Backoffice:**
  - Each queue row links to a new loan collection page `/collections/[loanId]`.
  - The page shows a summary header, the schedule and the contact history.
  - It has a "Log contact" form (channel, outcome, note).
  - A contact-rules panel shows the window, today's count against the limit and, when blocked, the reason. The form is then disabled, but this is cosmetic only, because the backend decides.
- **Demo seed:** Edwin Salazar (LN-90002) gets three manual contacts dated on the seed date, so a 4th contact that day shows the limit. It is seeded idempotently, so a database that already has the C1 seed also gets it.

**Out of scope** for this change:
- Promises to pay (C3).
- Restructuring (C4).
- Write-off (C5).
- Actually sending SMS.
- Visits and other channels.
- Changing or deleting a logged contact.
- Configurable contact hours or limits.

## Capabilities

### New Capabilities
- `collection-contacts`: the loan collection view, contact logging, and the contact-hour and frequency rules.

### Modified Capabilities
- None. The C1 queue is unchanged, apart from its rows linking to the new page.

## Impact
- **API:** two new endpoints on `CollectionsController`.
- **Schema:** no migration. It reuses `collection_activity` from C1, which was designed for this (C1 design D4).
- **Seed:** `seedCollections` gains an idempotent step for Edwin's contacts.
- **Backoffice:** a new route `/collections/[loanId]`, a server action and new API client functions.
- **Docs:** CONTEXT.md assumptions on contact rules, and an AI_LOG entry.

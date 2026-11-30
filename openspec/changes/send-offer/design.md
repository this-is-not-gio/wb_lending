# Design

## Context

On main, `APPROVED` is both "approved" and "offer open". `OfferService.accept` and `decline` require `APPROVED`; `sign` requires `OFFER_ACCEPTED`; booking is prepared only from `SIGNED`. `sla.ts` gives `APPROVED` and `OFFER_ACCEPTED` the owner Borrower with no hours. The portal's `OFFER_STATUSES` (`APPROVED`, `OFFER_ACCEPTED`, `SIGNED`) decide when the offer figures are shown. All status changes go through `transition()`, which writes the history row. The backoffice mirrors statuses in `lib/status.ts`, `stages.ts`, `queues.ts`, `next-action.ts` and `config.ts`. `queues.test.ts` reads the API's SLA table and fails if the two drift. `docs/CONTEXT.md` records "An open offer waits on the borrower" with no offer expiry; this change keeps that and moves the start of the wait from approval to the send.

## Goals / Non-Goals

**Goals:**
- An explicit, audited staff step that releases the offer to the borrower.
- A held Offer stage that lasts as long as the borrower needs, visible to staff.
- A way to demonstrate the borrower's side from the backoffice without breaking the rule that staff cannot act for the borrower.

**Non-Goals:**
- Offer expiry, reminders, notifications, withdrawing a sent offer, re-pricing after send, any staff accept or sign on the borrower's behalf.

## Decisions

**D1. New status `OFFER_SENT` instead of a flag on `APPROVED`.** Status is the single source of truth for who acts next, SLA, queues and portal visibility. A flag would need every one of those to read two fields. Cost: one more status to mirror in the backoffice. Alternative rejected: reuse `APPROVED` plus a `offer_sent_at` column.

**D2. `APPROVED` means "approved, not sent", owned by the approver, 24h SLA.** Stated assumption: any approver may send the offer, not only the one who approved it, and no authority limit applies because the terms are already approved. Auto-approved cases also wait here, so every offer has a human send step. If straight-through cases should auto-send, that is a later toggle, not part of this change.

**D3. The send is a staff action with its own route, `POST /applications/:id/offer/send`, role `APPROVER`.** Added to `OfferService` (it already owns the offer lifecycle) as `send(id, user)`: lock the row, assert `APPROVED` (else 409 with the same friendly message style as `assertStatus`), `transition(... OFFER_SENT, user, 'Offer sent')`. The route needs no idempotency key: the status guard makes a repeat a 409, like accept. It sits on a staff controller, not the portal controller, so the borrower guard rules are unchanged. The existing route-enumeration test for borrowers and tenant administrators must still refuse it.

**D4. The portal offer gate follows `OFFER_SENT`.** `OFFER_STATUSES` becomes `OFFER_SENT`, `OFFER_ACCEPTED`, `SIGNED`. `accept` and `decline` assert `OFFER_SENT`. `toBorrowerStatus`: `APPROVED` → "Approved, preparing your offer" (no action), `OFFER_SENT` → "Offer ready" with the existing next-action text. The borrower-facing next-action copy for `APPROVED` says no action is needed.

**D5. Held means no exit for staff and no timer.** `OFFER_SENT` and `OFFER_ACCEPTED` map to owner Borrower, hours null, so the SLA code produces no state. No job, cron or expiry is added. The borrower's decline (`OFFER_DECLINED`) is terminal and stays a closed status with no SLA. Withdrawal stays limited to `REFERRED` and `INFO_REQUESTED`.

**D6. Migration only widens the status check constraint.** New migration `1766300000000-OfferSent` drops and re-adds `application_status_check` with `OFFER_SENT` added. Rows already in `APPROVED` are not backfilled: they now show "Send offer to borrower" for an approver, which keeps the history honest (no fabricated "Offer sent" row). The `down` removes the value and first moves any `OFFER_SENT` rows back to `APPROVED` inside the migration so the constraint can be restored. If another branch has claimed the timestamp, pick the next free slot (see the local-DB and migration-slot note).

**D7. Backoffice mirrors the status; the demo borrower link is a plain link, not an action.** The stage tracker gains an Offer stage between Approval and Booking: `APPROVED`, `OFFER_SENT` and `OFFER_ACCEPTED` are at Offer, `SIGNED` at Booking. `OFFER_SENT` gets a status label ("Offer sent", info tone) and queue role `BORROWER`. `APPROVED` queue role becomes `APPROVER`. `next-action.ts`: `APPROVED` actor is the approver; `OFFER_SENT` and `OFFER_ACCEPTED` return "The borrower acts next". The Next action card renders `SendOfferAction` (client component, calls the send route through the existing server-action or API proxy pattern used by the other case actions, shows friendly errors through `friendlyDetail`) for an approver on `APPROVED`, and a read-only `OfferHeldBanner` for the held statuses. The banner's link opens the borrower portal case page (portal base URL from the existing backoffice config; the preview hub already runs `apps/web`). Opening it as the borrower uses the portal's own demo sign-in, so the rule "staff cannot accept or decline" is not bypassed.

**D8. Seed and tests.** Seed keeps one `APPROVED` case awaiting send and moves one to `OFFER_SENT`, so both ends can be walked in the preview. Tests that accept or decline first call send as an approver through a small shared helper.

## Risks / Trade-offs

- Cases that sit in `APPROVED` before this change now need a send click. Acceptable for an MVP with seeded data; noted in docs.
- Every auto-approved case now needs a human send, which slows the straight-through path. Recorded as an assumption in `docs/CONTEXT.md`; revisit if the PRD wants auto-send.
- The backoffice status lists are mirrored by hand. `queues.test.ts` catches drift in the SLA table, and a new test asserts `STATUSES` matches the API enum.
- The demo link depends on the portal being up. If `apps/web` is not running the link fails; the banner states this is a demo shortcut and does not block any staff work.

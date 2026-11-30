# Proposal

## Why

Today an approved case (`APPROVED`) is treated as an open offer: it appears in the borrower portal the moment it is approved, with no staff step. Nobody decides when the offer goes out, and the backoffice has no place that shows "the offer is out and we are waiting on the borrower". The approver or supervisor needs an explicit **Send offer** step. After that the case must be held at an Offer stage for as long as the borrower needs to accept or decline, and then to sign. Relates to the PRD lifecycle stage "Offer" (`docs/CONTEXT.md`, Lifecycle stages) and the loan-offer slice already on main.

## What Changes

- New status `OFFER_SENT`. `APPROVED` now means "approved, offer not yet sent" and is owned by the approver. Auto-approved cases also stop at `APPROVED` until an approver sends the offer.
- New API action `POST /applications/:id/offer/send` (role `APPROVER`). It moves `APPROVED` to `OFFER_SENT` and writes an "Offer sent" history row. Any other status gives 409.
- The borrower can see the offer and accept or decline it only from `OFFER_SENT`. On `APPROVED` the portal shows "Approved, preparing your offer" and offers no actions.
- The case is held with no expiry: `OFFER_SENT` and `OFFER_ACCEPTED` wait on the borrower and carry no SLA clock. The only exits are the borrower's decline (terminal), or accept and sign through to `SIGNED`.
- Backoffice: the Next action card gets a "Send offer to borrower" button for approvers on `APPROVED`. On `OFFER_SENT` and `OFFER_ACCEPTED` it shows a held banner with "Waiting for the borrower" and a link that opens the borrower portal for that case, so a demo can play the borrower. Staff still cannot accept, decline or sign for the borrower.
- Queues, stage tracker, status badges and the SLA table treat `OFFER_SENT` correctly. `APPROVED` moves into the approver's queue.
- Tests, seed (one case waiting to be sent and one already sent) and docs are updated with the behavior.

## Capabilities

### New Capabilities
<!-- None: the new requirements extend existing capabilities. -->

### Modified Capabilities
- `loan-offer`: adds "Send the offer" and "Offer held until the borrower acts". Modifies "Accept or decline the offer" so it starts from `OFFER_SENT`, and "Offer terms" so the offer is presented from `OFFER_SENT`.
- `borrower-portal`: modifies "Borrower-visible status", "Borrower creates an application", "No internal decision detail" and "Portal screens" so the shown status after approval is "Approved, preparing your offer" until the offer is sent.
- `work-queues`: modifies "Stage SLA policy" for `APPROVED`, `OFFER_SENT`, `OFFER_ACCEPTED` and `SIGNED`.
- `case-view`: adds "Offer step on the case page"; modifies "Stage tracker" (new Offer stage) and "Next action" (loan ops scenario).
- `loan-application`: modifies "Offer and signing statuses in the list" (adds `OFFER_SENT`).

## Impact

- `packages/base`: `ApplicationStatus` (`OFFER_SENT`), a migration for the status check constraint, `OfferService.send` and its route, `application/sla.ts`, `portal/borrower-status.ts`, `portal/portal.service.ts` (`OFFER_STATUSES`), `application.service.ts` (`TERMS_STATUSES`; the booking gate stays `SIGNED` only), seed.
- `apps/backoffice`: `lib/status.ts`, `lib/stages.ts`, `lib/queues.ts`, `lib/next-action.ts`, `lib/config.ts` (`STATUSES`), the Next action card, a send-offer action component.
- `apps/web`: the offer screen shows actions only on `OFFER_SENT`; `APPROVED` shows the waiting message.
- `docs/CONTEXT.md`: the assumption that `APPROVED` has no staff owner is replaced.
- Existing tests that accept or decline from `APPROVED` (`loan-offer.spec.ts`, `borrower-portal.spec.ts`, the aml-screening booking tests) must send the offer first.

**Out of scope:** offer expiry or reminders, withdrawing a sent offer, email or SMS notifications, changing approved terms after the send, staff acting for the borrower, any real e-sign or messaging provider.

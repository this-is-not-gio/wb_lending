# Proposal

## Why

Today the borrower is invisible: staff key in applications, information requests go nowhere the borrower can see, approval is treated as accepted (`docs/CONTEXT.md` assumption "Offer acceptance is assumed once a loan is approved"), and booking starts straight from `APPROVED` with no signed agreement. The PRD expects borrower self-service for applying, answering document requests, reviewing offers and e-signing (LND-INT-001/006, LND-WF-007, LND-WF-009, LND-SS-001/002, LND-DOC-004/005, LND-CMP-002). A lightweight portal closes that loop for the demo.

## What Changes

- New borrower web app in `apps/web` (Next.js, port 3001): demo sign-in by picking a seeded applicant, a "My applications" list, a new-application form, an application page with plain-language status, document requests, the offer, and the agreement to sign.
- New `BORROWER` role and borrower demo sign-in. Borrower tokens reach only `/portal/*` routes and only their own applications; every staff route refuses them.
- Borrower creates an application for themself (product, amount, tenor, purpose, documents, three consents). It runs the same validation and automated decision as an officer-created application.
- Borrower sees the open information request and uploads documents against it; the officer still marks it complied.
- Borrower sees committee and review outcomes as a plain-language status only (never votes, minutes, scores or internal reason codes).
- Offer: an `APPROVED` case is an open offer. The borrower accepts (`OFFER_ACCEPTED`) or declines (`OFFER_DECLINED`, terminal).
- Agreement: after accepting, the borrower acknowledges the disclosure and e-signs through a new simulated e-sign service with a failure switch. Success moves the case to `SIGNED` and stores a signature certificate.
- **BREAKING** Booking: loan ops can prepare booking only for a `SIGNED` case (was `APPROVED`).

## Capabilities

### New Capabilities
- `borrower-portal`: borrower sign-in, scoping to own applications, self-service application, borrower-visible status, information-request responses, and the portal screens.
- `loan-offer`: offer acceptance or decline by the borrower, disclosure acknowledgement, and e-signature of the loan agreement through the simulated e-sign service.

### Modified Capabilities
- `loan-booking`: "Loan ops prepares booking" now requires `SIGNED` instead of `APPROVED`.
- `credit-committee`: "Quorum resolves the case" scenario "Approved by committee can be booked" now goes through offer acceptance and signing.
- `loan-booking` (also): supervisor reject returns to `SIGNED`; history and case-page booking panel use `SIGNED`.
- `staff-access`: new requirement, the `BORROWER` role is deny-by-default (reaches only routes that name it).
- `work-queues`: loan ops My queue lists `SIGNED` instead of `APPROVED`.
- `case-view`: Next action on `APPROVED`/`OFFER_ACCEPTED` says the borrower acts next; prepare appears on `SIGNED`.
- `integrations-console`: "Case page has no switches" scenario uses `SIGNED`.
- `loan-application`: list filter and badges for `OFFER_ACCEPTED`, `OFFER_DECLINED`, `SIGNED`.
- `backoffice-ui`: one sign-in page for customers and staff (account selects); typed email/employee ID + password sign-in removed.

## Out of scope

- Counter-offer negotiation by the borrower (they accept or decline the approved terms only); top-up and repeat offers (SS-008).
- Post-booking self-service: balance, schedule, repayments, statements, payoff, restructuring requests (SS-003 to SS-007).
- Real authentication, OTP, password or KYC; real e-sign providers; PDF generation. The agreement is rendered as HTML from the frozen terms.
- Bank-side counter-signature; save-and-resume of borrower drafts (INT-003); offer expiry timers (WF-012).
- Notifications (email/SMS).

## Impact

- `packages/core`: `Role.BORROWER`; `RolesGuard` made deny-by-default for it (security-critical).
- `packages/contracts`: new `ESign` port.
- `packages/base`: new `portal` and `offer` modules, e-sign simulator registered in the integrations console and call log, migration `1766100000000-BorrowerPortal`, booking prepare status check, seed paths for demo.
- `apps/api`: register modules. `apps/web`: new Next.js app. `scripts/preview.mjs`: launch the portal alongside the backoffice.
- `apps/backoffice`: case page shows the new statuses (`OFFER_ACCEPTED`, `OFFER_DECLINED`, `SIGNED`) and signature certificate; booking action appears on `SIGNED`.
- Docs: replace the "Offer acceptance is assumed" assumption in `docs/CONTEXT.md`; add an `docs/AI_LOG.md` entry.

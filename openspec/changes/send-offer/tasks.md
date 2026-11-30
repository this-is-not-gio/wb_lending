# Tasks

## 1. Status and database
- [ ] 1.1 Add `OFFER_SENT = 'OFFER_SENT'` to `ApplicationStatus` in `packages/base/src/application/application.entity.ts`.
- [ ] 1.2 Migration `1766300000000-OfferSent`: widen `application_status_check` with `OFFER_SENT`; `down` moves `OFFER_SENT` rows back to `APPROVED` before restoring the old constraint. Automated test (API spec using the test DB): inserting an `OFFER_SENT` row succeeds after `up`; after `down` the constraint rejects it and former `OFFER_SENT` rows read `APPROVED` (design D6).
- [ ] 1.3 `sla.ts`: `APPROVED` → `{ hours: 24, owner: 'Approvers', role: Role.APPROVER }`; `OFFER_SENT` → owner Borrower, no hours. Update `sla.spec.ts` for the "Approved case waits for the approver" and "Offer held with the borrower" scenarios.

## 2. Send the offer (API)
- [ ] 2.1 `OfferService.send(id, user)`: lock, assert `APPROVED`, `transition` to `OFFER_SENT` with action "Offer sent" (design D3).
- [ ] 2.2 Route `POST /applications/:id/offer/send` with `@Roles(Role.APPROVER)` on the staff application controller; returns the case view.
- [ ] 2.3 API tests (loan-offer spec "Send the offer"): Rina sends Maria's offer → 200, `OFFER_SENT`, history row by Rina; send twice → 409, one history row; Paolo and Marco → 403; `PENDING_APPROVAL` → 409; borrower token → 403; tenant admin → 403.
- [ ] 2.4 `accept` and `decline` assert `OFFER_SENT`; update `loan-offer.spec.ts` and `borrower-portal.spec.ts` (accept before send → 409, "Accept or decline the offer" scenarios) and add a shared `sendOffer` test helper.
- [ ] 2.5 Update the aml-screening and other booking tests that go through accept and sign so they send the offer first.
- [ ] 2.7 Test "Held with no staff exit": a case `OFFER_SENT` for 90 days (history backdated) has no SLA state; accept, decline, sign and withdraw by every staff role are refused (403 or 409) and the status is unchanged.
- [ ] 2.8 Tests "Maria's offer" and "Counter-offer terms": after send, the portal offer shows the approved figures in centavos; before send, no offer figures ("Offer not sent yet").
- [ ] 2.6 Booking test: prepare booking on `OFFER_SENT` and `OFFER_ACCEPTED` → 409 (spec "Booking stays blocked").

## 3. Portal
- [ ] 3.1 `portal.service.ts`: `OFFER_STATUSES` = `OFFER_SENT`, `OFFER_ACCEPTED`, `SIGNED`; no offer figures on `APPROVED`. `application.service.ts`: add `OFFER_SENT` to `TERMS_STATUSES`.
- [ ] 3.2 `borrower-status.ts`: `APPROVED` → "Approved, preparing your offer" with the no-action text; `OFFER_SENT` → "Offer ready" with the existing accept-or-decline text. Tests for the status mapping, "Approved, offer not sent" and "Offer not sent yet" scenarios.
- [ ] 3.3 `apps/web` offer screen shows accept and decline only on `OFFER_SENT`; update `application-page.test.tsx`.

## 4. Backoffice
- [ ] 4.1 Mirror the status: `lib/config.ts` `STATUSES`, `lib/status.ts` ("Offer sent", info tone), `lib/queues.ts` (`APPROVED` → `APPROVER`, `OFFER_SENT` → `BORROWER`), `lib/next-action.ts`. `stages.ts` gains the Offer stage (`APPROVED`, `OFFER_SENT`, `OFFER_ACCEPTED` at Offer, `SIGNED` at Booking, `OFFER_DECLINED` ends at Offer). Update their tests for the case-view "Stage tracker" scenarios and the work-queues scenario "Approved case waits for the approver" (approver My queue); `queues.test.ts` must pass against the API table. Add the `OFFER_SENT` list filter test (loan-application).
- [ ] 4.2 `SendOfferAction` client component: "Send offer to borrower" button for approvers on `APPROVED`, friendly error on 409 (design D7). Component test for the label, the call, and the 409 message.
- [ ] 4.3 `OfferHeldBanner` on `OFFER_SENT` and `OFFER_ACCEPTED`: "Offer sent, waiting for the borrower", sent date from history, what the borrower does next, link to the borrower portal case page, no accept, decline or sign button. Tests for each scenario in case-view "Offer step on the case page".
- [ ] 4.4 Wire both into `next-action-card.tsx`, keeping the destructive-button and outcome-banner conventions.

## 5. Seed and docs
- [ ] 5.1 Seed: one `APPROVED` case awaiting send and one `OFFER_SENT` case; check the seed still passes the existing seed tests.
- [ ] 5.2 `docs/CONTEXT.md` Assumptions: any approver may send; auto-approved cases also wait for the send; no offer expiry; existing `APPROVED` rows are not backfilled. Update the lifecycle note and the borrower-portal flow doc.
- [ ] 5.3 `docs/AI_LOG.md` entry for the decision to add `OFFER_SENT` rather than a flag.

## 6. Verification
- [ ] 6.1 Run `pnpm tsc --noEmit` and the full vitest and API suites; all green.
- [ ] 6.2 Walk it in `pnpm preview`: Rina sends Maria's offer, Maria accepts and signs in the portal, Marco prepares booking; Joel's declined path; confirm the held banner and the queue placement.

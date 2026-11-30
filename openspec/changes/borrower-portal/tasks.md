# Tasks: borrower-portal

## 1. Contracts and roles
- [x] 1.1 Add `Role.BORROWER` to `packages/core/src/roles.ts` and make `RolesGuard` deny-by-default for it like `TENANT_ADMIN` (design D1). Guard unit tests: BORROWER refused on a route with no `@Roles()`, refused on a staff `@Roles()` route, allowed on `@Roles(Role.BORROWER)` and `@AnySignedIn()`.
- [x] 1.2 Add `ESign` port to `packages/contracts/src/index.ts` (D8).
- [x] 1.3 API test: borrower token on `GET /applications` and `GET /applications/:id` → 403 with no data; route-enumeration test: every non-public, non-portal route → 403 for a borrower (staff-access: Borrower reaches only routes that name the role).
- [x] 1.4 `GET /auth/me` with a borrower token returns `{id: applicantId, name, role: BORROWER}` only, no staff lookup or staff data (test).

## 2. Database
- [x] 2.1 Migration `1766100000000-BorrowerPortal`: statuses usable (`OFFER_ACCEPTED`, `OFFER_DECLINED`, `SIGNED`), `application.offer_decline_reason`, `application_consent`, `document.uploaded_by_applicant_id`, `information_request.borrower_responded_at` + `borrower_note`, `signature_certificate` with UPDATE/DELETE-reject trigger (D3, D4, D5, D7, D9).
- [x] 2.2 Add the three statuses to `ApplicationStatus`.

## 3. E-sign simulator
- [x] 3.1 Simulator with `NORMAL/OUTAGE/TIMEOUT`, registered in the integrations registry as `e-sign`, calls logged to `integration_call`; `PUT /simulators/e-sign` works for TENANT_ADMIN.
- [x] 3.2 Tests: outage → 503, call log row `OUTAGE`; timeout → 503, row `TIMEOUT`; restore → success with the same idempotency key (spec: E-sign service outage).

## 4. Borrower auth and access
- [x] 4.1 `GET /portal/auth/applicants` and `POST /portal/auth/demo-login` (D1). Tests: Maria signs in; unknown applicant 401.
- [x] 4.2 `PortalAccessService.loadOwned` (D2). Tests: own list only, newest first; Joel's app by Maria → 404; staff token on portal route → 403; no token on portal route → 401.

## 5. Self-service application
- [x] 5.1 Extract shared create path from `application.service.ts` (D3), no behaviour change for staff (existing tests stay green).
- [x] 5.2 `POST /portal/documents` upload with applicant ownership (D4). Tests: upload payslip 201; attach Joel's doc → 422.
- [x] 5.3 `POST /portal/applications` with consents. Tests: Maria applies → 201, borrower status "Offer ready", first history row actor Maria/BORROWER; `application_consent` row has time, terms version and channel `PORTAL`; consent missing → 422; above product max → 422; body applicant id ignored.
- [x] 5.4 `GET /portal/applications`, `GET /portal/applications/:id` with whitelist DTO (D6). Test: list items have exactly reference, product, amount, tenor, borrower status and submitted time.

## 6. Status and privacy
- [x] 6.1 `toBorrowerStatus` unit test covering every row of the mapping table plus unmapped → "In progress"; committee case shows the "In review" next action text.
- [x] 6.2 Tests: committee-approved case response has no vote/voter/condition/minutes keys; declined shows fixed message and no reason code.

## 7. Information request response
- [x] 7.1 `POST /portal/applications/:id/info-response` (D5). Tests: Joel responds → 200, doc attached, still `INFO_REQUESTED`, history "Borrower responded"; empty → 422; not open → 409.
- [x] 7.2 Backoffice case page shows borrower response time and note on the request card; API test that the staff case detail returns them, and a component test for the card.

## 8. Offer and signing
- [x] 8.1 Offer terms on read (D7). Tests: Maria grade A offer matches booking schedule figures; Joel's counter-offer terms used.
- [x] 8.2 `POST /portal/applications/:id/offer/accept` and `/offer/decline`. Tests: accept → `OFFER_ACCEPTED` + history; decline with reason → `OFFER_DECLINED`, prepare then 409; accept twice → 409; staff token → 403.
- [x] 8.3 `GET /portal/applications/:id/agreement` (HTML + hash + disclosure text). Tests: available on `OFFER_ACCEPTED`, figures match the offer, hash equals the certificate's after signing; 409 on `APPROVED`.
- [x] 8.4 `POST /portal/applications/:id/sign` with `Idempotency-Key` (D8, D9). Tests: disclosure false → 422; success → `SIGNED`, certificate stored, history; same key twice → one certificate, one e-sign call; missing key → 400; UPDATE/DELETE on certificate rejected by DB; wrong status → 409.
- [x] 8.5 Certificate shown on backoffice case page and in the portal application response. Tests: staff case detail and portal detail both include envelope id, signed time and hash.

## 9. Booking gate
- [x] 9.1 Prepare requires `SIGNED` (D10). Tests: `APPROVED` and `OFFER_ACCEPTED` → 409; F1 and F2 prepare after sign; checklist incomplete stays `SIGNED`; committee-approved case books at grade E after sign.
- [x] 9.1a Supervisor reject returns to `SIGNED` (`booking.service.ts:116`). Tests: reject → `SIGNED`, certificate unchanged, Marco prepares again; history "Booking prepared" is `SIGNED`→`PENDING_CHECKER`.
- [x] 9.1b Status filter accepts `OFFER_ACCEPTED`, `OFFER_DECLINED`, `SIGNED`; test the Signed filter scenario. Withdraw on `APPROVED`/`OFFER_ACCEPTED`/`SIGNED` → 409 (regression test).
- [x] 9.2 Update existing booking/committee/backoffice tests and e2e fixtures to accept+sign before prepare (helper).
- [x] 9.3 Backoffice: Next action on `APPROVED`/`OFFER_ACCEPTED` shows no booking action and "borrower acts next"; prepare on `SIGNED`; loan ops My queue lists only `SIGNED`; status badges for the three new statuses; no simulator switch on `SIGNED`. Component tests for each (case-view, work-queues, loan-booking panel, integrations-console scenarios).
- [ ] 9.4 Seed changes (D11).

## 10. Portal app (`apps/web`)
- [x] 10.1 Scaffold Next.js app on port 3001 mirroring backoffice config, using `packages/ui`.
- [x] 10.2 `/login`, `/applications`, `/applications/new` (pesos in, centavos out, uploads, three consents), `/applications/[id]` (status, documents, request form, offer accept/decline, agreement + disclosure + sign, certificate).
- [x] 10.3 Component tests: apply from the portal lands on "Offer ready"; open request shows items and upload-and-respond form.
- [x] 10.4 Add the portal to `scripts/preview.mjs` and its hub.

## 11. Docs and verification
- [x] 11.1 `docs/CONTEXT.md`: replace "Offer acceptance is assumed" with the portal flow; add assumption "borrower demo sign-in has no secret (synthetic demo)".
- [x] 11.2 `docs/AI_LOG.md` entry for the booking gate decision and the status-mapping whitelist.
- [x] 11.3 README: portal URL and demo walkthrough (Maria applies → accepts → signs → Marco prepares → Ella confirms).
- [ ] 11.4 `pnpm test` green; walk every scenario in the running app via `pnpm preview`.

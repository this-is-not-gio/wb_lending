# Design: borrower-portal

## Context

- Staff auth is demo JWT (`packages/base/src/auth/auth.ts`); `RolesGuard` (`packages/core/src/guards.ts`) lets any signed-in user through routes with no `@Roles()` (line 26), e.g. `GET /applications` and `GET /applications/:id` (`application.controller.ts:59,64`). Only `TENANT_ADMIN` is deny-by-default (lines 19-25): it reaches routes whose `@Roles()` names it or that carry `@AnySignedIn()`.
- Status changes go only through `transition()` (`packages/base/src/application/transition.ts`), which writes the activity-history row in the same transaction.
- `apps/web` exists as an empty package (`package.json` only). `apps/backoffice` is the Next.js 16 + shadcn reference app on port 3000; `scripts/preview.mjs` launches api + backoffice per worktree.
- Booking prepare (`packages/base/src/booking/booking.service.ts`) checks `APPROVED`; pricing and schedule (`packages/base/src/catalog/schedule`, loan-pricing spec) already produce exact integer-centavo schedules.
- Simulators (bureau, core banking, disbursement) sit behind ports in `packages/contracts`, with a mode switch at `/simulators/<service>`, registered in the integrations console and written to `integration_call`.

## Goals / Non-Goals

**Goals:** borrower can apply, respond to info requests, see a safe status, accept/decline, e-sign; booking gated on `SIGNED`; all rules in the backend.

**Non-Goals:** real auth, counter-offer negotiation by borrower, post-booking self-service, PDF agreements, bank counter-signature, offer expiry.

## Decisions

### D1. Borrower identity = applicant
`Role.BORROWER` added to `packages/core/src/roles.ts`. `POST /portal/auth/demo-login { applicantId }` (public) signs `{ sub: applicantId, name: fullName, role: BORROWER }` with the same secret and 8h expiry. `GET /portal/auth/applicants` (public) returns `[{id, fullName}]` only. **Guard change (security-critical):** extend the existing `TENANT_ADMIN` deny-by-default branch in `RolesGuard` to `BORROWER` too (`if (role === TENANT_ADMIN || role === BORROWER)`): allowed only on `@AnySignedIn()` or a `@Roles()` that names the role. Without this, borrowers would read every application with scores and reason codes through the unannotated staff routes. All portal routes use `@Roles(Role.BORROWER)`; staff are not in that list, so they get 403. An e2e test enumerates every registered route (Nest `DiscoveryService`/router) and asserts a borrower token gets 403 on each non-public, non-portal one.
*Alternative rejected:* reference + date of birth — more realistic but more work, and the user chose demo pick.

### D2. Ownership check in one place
A `PortalAccessService.loadOwned(applicationId, user)` loads the application and throws `NotFoundException` when `applicantId !== user.id`. Every portal handler that takes an application id calls it first. 404, not 403, so no existence leak.

### D3. Borrower-created applications reuse the staff create path
Extract the body of the existing create (validation, `SUBMITTED` insert, document attach, decision run) from `application.service.ts` into a method taking `(applicantId, input, actor)`, so the staff and portal controllers share it. Portal passes `applicantId = user.id` and ignores any applicant id in the body. `created_by_id`, `activity_history.actor_id` and `document.uploaded_by_id` were created as `REFERENCES staff(id)` (Foundation, ApplicationDocuments migrations); migration `1766100000000-BorrowerPortal` drops those three foreign keys so they are plain uuids, and `created_by_id` stores the applicant id; history rows carry `actorRole = BORROWER`. The case page renders "Maria Santos (Borrower)" from the history row.
Consents: new table `application_consent` (application_id, credit_check, data_processing, terms, terms_version `'2026-11'`, channel `PORTAL`, consented_at). Staff path keeps its browser-side consent (application-drafts spec) and writes no row.

### D4. Document ownership
Add nullable `uploaded_by_applicant_id` to the document table; the portal also stores the applicant id in `uploaded_by_id` (its staff FK is dropped, see D3). Portal upload sets both; the portal create/respond paths reject any document id whose `uploaded_by_applicant_id` is not the borrower, or that is already attached. Same sniff/size checks as staff upload (`documents/sniff.ts`).

### D5. Information request response
Add `borrower_responded_at timestamptz null` and `borrower_note text null` to `information_request`. `POST /portal/applications/:id/info-response { documentIds[], note? }` attaches documents, sets the two columns, and calls `recordHistory(m, id, 'INFO_REQUESTED', 'INFO_REQUESTED', borrower, 'Borrower responded')` (same from/to: status unchanged, but still an activity row per non-negotiable). A second response overwrites note/time and adds documents (latest wins). Officer "mark complied" is untouched.

### D6. Borrower status mapping is backend-owned
A pure function `toBorrowerStatus(status) → { label, nextAction }` in the portal module, unit-tested against the spec table. The portal DTO is a whitelist (reference, product name, amounts, tenor, borrower status, submitted time, documents, open request, offer, certificate). Never spread the entity; a test asserts forbidden keys (`status`, `grade`, `score`, `reasonCodes`, `votes`, `minutes`, `conditions`) are absent.

### D7. Offer state machine
`APPROVED` = offer open (no new state needed, so auto-approval, approver and committee paths stay unchanged). New statuses in `ApplicationStatus`: `OFFER_ACCEPTED`, `OFFER_DECLINED` (terminal), `SIGNED`.

```
APPROVED ──accept──▶ OFFER_ACCEPTED ──sign──▶ SIGNED ──prepare──▶ PENDING_CHECKER ─▶ DISBURSED
    └──decline──▶ OFFER_DECLINED (terminal)
```

Offer terms are computed on read from approved terms (or requested ones when `approved_*` is null) and the grade's pricing via the existing schedule code, so the offer, agreement and booking always agree. Decline reason stored in a new nullable `offer_decline_reason` column on application.

### D8. E-sign port and simulator
`packages/contracts`: `interface ESign { sign(req: { envelopeRef: string; signerName: string; documentHash: string }): Promise<{ envelopeId: string; signedAt: string }> }`. Simulator in `packages/base/src/catalog/simulators` alongside the others, with mode `NORMAL | OUTAGE | TIMEOUT`, registered in the integrations registry (key `e-sign`, category "E-signature", fallback "Borrowers cannot sign; booking waits until restored") so the admin screen and `PUT /simulators/e-sign` work like the rest, and calls go through the same `integration_call` logging wrapper.
Agreement content = deterministic HTML rendered from the offer terms + borrower name + reference; `documentHash` = SHA-256 of that HTML. Failure → 503 problem-details, no state change.

### D9. Signature certificate + idempotency
Table `signature_certificate` (id, application_id unique, envelope_id, signer_applicant_id, signer_name, signed_at, document_hash, terms_version, channel), with a trigger rejecting UPDATE/DELETE (same pattern as `admin_audit` in migration `1765500000000-IntegrationsConsole`). Sign requires `Idempotency-Key`; reuse `booking/idempotency.service.ts` with scope `esign`. Certificate insert + `transition(OFFER_ACCEPTED→SIGNED)` in one transaction after the e-sign call succeeds. Idempotency scope is `esign` (separate from booking keys). A 503 (outage/timeout) result SHALL NOT be stored as the key's final result, so the same key can be retried after restore.

### D10. Booking gate
In `booking.service.ts` prepare, change the allowed status from `APPROVED` to `SIGNED`; supervisor reject (`booking.service.ts:116`) returns the case to `SIGNED` (not `APPROVED`), keeping the certificate. Loan ops work queue lists `SIGNED`. Withdrawal stays limited to `REFERRED`/`INFO_REQUESTED` (information-request spec), so `APPROVED`, `OFFER_ACCEPTED` and `SIGNED` cannot be withdrawn; the borrower's decline is the way out of an offer. Booking checklist unchanged. Backoffice case page: show "Waiting for borrower to accept/sign" next action on `APPROVED`/`OFFER_ACCEPTED`, booking action on `SIGNED`, signature certificate card.

### D11. Seed and demo data
Seed: existing seeded cases that are `APPROVED` and meant to be booked in demos move to `SIGNED` with a seeded certificate (envelope id `SIM-ENV-SEED-…`) so booking demos still work; keep at least one `APPROVED` case per Maria and Joel so the portal offer flow is demonstrable. Booked/disbursed seed cases are unchanged.

### D12. Portal app
`apps/web`: Next.js 16, same stack as backoffice (shadcn via `packages/ui`, server actions calling the API with the token in an httpOnly cookie), port 3001. Routes: `/login`, `/applications`, `/applications/new`, `/applications/[id]` (status, documents, request form, offer card with Accept/Decline, agreement + disclosure checkbox + Sign). `scripts/preview.mjs` gains a third process for the portal and links it on the hub.

### D13. Migration slot
`1766100000000-BorrowerPortal` (sibling worktrees may take `17658…`–`17660…`). DB created UTF8.

## Risks / Trade-offs

- **Booking gate breaks existing tests and e2e** that prepare from `APPROVED` → fixtures must accept+sign first (helper `signOffer(appId)` in test utils). Expected, listed in tasks.
- Demo sign-in has no secret: any visitor can be any borrower. Acceptable for synthetic demo; noted in CONTEXT assumptions.
- Offer computed on read: if pricing config changed between approval and booking terms could drift. Booking already freezes at prepare; acceptable for MVP.

## Open Questions

- None blocking. Counter-offer negotiation and offer expiry deferred.

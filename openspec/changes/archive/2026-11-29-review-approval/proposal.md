# Proposal

## Why

After `decisioning`, a referred case (`REFERRED`) has nowhere to go. The PRD requires a manual review: the loan officer recommends approve, decline or a counter-offer with a recorded reason, and an approver acts only within their authority (LND-WF-004), never on a case they prepared (maker-checker, LND-WF-005 / LND-CMP-011). This is the middle of demo flow F2: Joel Reyes is referred (612 C, thin file), Paolo Tan recommends a counter-offer of ₱120,000 over 36 months, and Rina Aquino approves it within her ₱1,000,000 authority. Source: `docs/CONTEXT.md` → Referral review; ADR-0001 R3, R7, R8.

## What Changes

- **Officer recommendation.** `POST /applications/:id/recommendation` (loan officer only) on a `REFERRED` case: `APPROVE`, `DECLINE` or `COUNTER_OFFER` (new amount and tenor within product limits), with a recommendation reason code and an optional note. The case moves to `PENDING_APPROVAL`.
- **Reason required.** A referred case's automated outcome is REFER, so every recommendation differs from it and needs a reason code. `RR_OTHER` also needs a note.
- **Approver action.** `POST /applications/:id/approval` (approver only) on a `PENDING_APPROVAL` case: `APPROVE` (approves the recommended terms), `DECLINE`, or `RETURN` (back to the officer as `REFERRED`, note required).
- **Authority check.** Approving uses the engine's `canApprove` with the approved amount and the decision grade. A breach is refused with 403 problem-details (`ABOVE_AUTHORITY` or `GRADE_NOT_ALLOWED`, hint "Route to credit committee."), and the status does not change.
- **Ungraded referral.** A case referred with `BUREAU_UNAVAILABLE` has no score or grade, so approval is refused (`NO_GRADE`, "Route to credit committee."); decline and return still work.
- **Maker-checker.** The person who made the live recommendation can never approve or decline that case, whatever their role (`assertMakerChecker`).
- **Approved terms.** The case exposes `approvedTerms` (amount, tenor, grade, monthly payment from `price()`): the recommended terms after approval, or the requested terms for an auto-approved case. Booking uses this.
- **Review record.** Every recommendation and approver action is stored as an append-only review action, plus a history row for each status change.
- **Error mapping (R8).** `MakerCheckerError` → 403 and engine `RangeError` → 422, both as problem-details.
- **Backoffice.** The case page gets a review panel: the officer form (with a monthly payment preview for a counter-offer) and the approver buttons, which show the blocked reason and hint.

Out of scope: booking (`booking`), a credit committee workflow (a breach is only blocked and hinted), info-requested and withdrawn exits, overriding knockouts.

## Capabilities

### New Capabilities
- `referral-review`: officer recommendation, approver action, authority and maker-checker enforcement, approved terms, review trail.

### Modified Capabilities
- `loan-application`: the list filter gains `PENDING_APPROVAL`; the case view gains review actions and approved terms (modifies the `decisioning` version of "Persistence and viewing").

## Impact

- `packages/base/review/`: service, controller, `review_action` entity, migration (table + append-only trigger, `PENDING_APPROVAL` status, approved-terms columns), problem-details mapping.
- `packages/core`: `Grade` moves here from the decision engine (reviewer nit), re-exported for compatibility.
- `apps/api`: an e2e test for every Scenario.
- `apps/backoffice`: review panel, `PENDING_APPROVAL` status.
- Depends on `decisioning` being merged (statuses `REFERRED`, `APPROVED`, `DECLINED` and the decision record's grade).

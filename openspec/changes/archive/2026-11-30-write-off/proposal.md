# Proposal

## Why
F7 step 4 (see `docs/epics/collections.md`) covers a loan that cannot be cured. Arnel Pascual, at 128 DPD, is recommended for write-off, the write-off is approved within authority, and recoveries are tracked (LND-CLX-008).

C1–C4 can contact, record promises and restructure, but a loan that cannot be cured stays in the queue forever. This slice (C5, the stretch slice) adds the write-off workflow:
- only loans at DPD ≥ 120 are eligible
- a different person approves (maker-checker), within their authority
- money recovered after the write-off is recorded with a running total

## What Changes
- **A write-off request on a loan**, recommended by the `COLLECTIONS` role, with a reason and the written-off amount. The amount is the loan's outstanding principal at the time of recommendation. Status moves RECOMMENDED → WRITTEN_OFF, or to REJECTED. Every transition writes an activity-history row.
- **`POST /collections/accounts/:id/write-offs`** `{ reason }` is refused as follows:
  - below 120 DPD: 422 `/problems/not-eligible`
  - the loan already has a RECOMMENDED request or is written off: 422 `/problems/write-off-open`
  - the loan has a restructure request in REQUESTED, PROPOSED or APPROVED: 422 `/problems/restructure-open`
- **Approver decides (`APPROVER` role):**
  - `POST /collections/write-offs/:id/approve`: **the recommender can never approve** (403 `/problems/same-maker-checker`). The amount and the loan's grade are checked against the approver's authority (403 `/problems/authority-breach`, with the committee hint). On success the request is WRITTEN_OFF.
  - `POST /collections/write-offs/:id/reject` `{ reason }` gives REJECTED.
- **A written-off loan** leaves the collector queue and summary. New contacts, promises and restructure requests on it are refused with 422 `/problems/written-off`.
- **Recoveries:** `POST /collections/write-offs/:id/recoveries` `{ amountCentavos, receivedOn, note }`, for the `COLLECTIONS` role, with an `Idempotency-Key`.
  - Recoveries are append-only.
  - The amount must be > 0 and no more than the amount still unrecovered.
  - The request shows the recovered total and the remaining amount.
- **Reads:**
  - `GET /collections/write-offs?status=` and `GET /collections/write-offs/:id`, for the `COLLECTIONS` and `APPROVER` roles.
  - The C2 loan view gains `writeOff`, the loan's latest request.
- **Backoffice:**
  - A Recommend write-off action on the loan page, shown at DPD ≥ 120.
  - A Write-offs list with a Record recovery form.
  - A Write-offs approvals tab for the approver.
  - Refusals are shown inline. Hiding buttons is cosmetic only.

**Out of scope:**
- Writing off interest, fees or part of a balance.
- Notifying core banking. The write-off is recorded in the app only.
- Reversing a write-off.
- Agency placement (CLX-006, Phase 2).
- Credit-committee routing. The approval is blocked, and the existing committee hint is returned.

## Capabilities

### New Capabilities
- `loan-write-off`: write-off recommendation, maker-checker approval within authority, the written-off state, recoveries, and their screens.

### Modified Capabilities
None.

## Impact
- **Contracts:** request and response types for the write-off endpoints.
- **Schema:** migration `WriteOff`:
  - `write_off_request`, with a partial unique index that allows one live request per loan
  - the append-only `write_off_recovery`, protected by `forbid_history_change()`
- **Pure rules:** `collections/write-off-rules.ts` holds eligibility, transitions and the recovery cap.
- **Collections reads:** the queue, summary, contact, promise and restructure paths exclude or refuse written-off loans.
- **API:** a new `WriteOffController` and service. They reuse `IdempotencyService`, `canApprove` and `assertMakerChecker`.
- **Backoffice:** the action, the list, the recovery form, the approver tab and its nav entry.
- **Docs:** CONTEXT.md assumptions and an AI_LOG entry.

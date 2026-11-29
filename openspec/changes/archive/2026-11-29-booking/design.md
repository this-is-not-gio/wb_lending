# Design

## Context
`review-approval` gives every `APPROVED` case `approvedTerms` (amount, tenor, grade). `decision-engine` already has `price()` and `buildSchedule()` (integer centavos, remainder on the last installment, R2) and `assertMakerChecker()`. `decisioning` set the pattern for a simulated service: a port in `packages/contracts`, an in-memory mode switch, a Nest token so tests can swap it, and `GET/PUT /simulators/<name>`.

## Decisions

### D1. State machine
`APPROVED` → (prepare, Marco) → `PENDING_CHECKER` → (confirm, Ella, core + disbursement succeed) → `DISBURSED`; (reject, Ella) → `APPROVED`. A failed confirm leaves the case `PENDING_CHECKER` (the request stays `CONFIRMING`). Other starting statuses give 409. Each move uses `transition()`.

### D2. Booking request
`booking_request`: `id`, `application_id`, `prepared_by`, `amount_centavos`, `tenor_months`, `grade`, `monthly_rate_bps`, `total_interest_centavos`, `processing_fee_centavos`, `total_repayable_centavos`, `first_due_date`, `status` (`PENDING` | `CONFIRMING` | `REJECTED` | `COMPLETED`), `last_error`, `attempt_started_at` (set while a confirm attempt is running, null otherwise), `created_at`. Terms are copied from `approvedTerms` and frozen. First due date = booking date + 1 month (date-only, Asia/Manila). A rejected request stays for audit; preparing again creates a new one. At most one open (`PENDING` or `CONFIRMING`) request per application (partial unique index). `CONFIRMING` means a confirm is in flight or was interrupted: reject and prepare refuse with 409 while it is set; a confirm (retry) accepts `PENDING` or `CONFIRMING`.

### D3. Maker-checker
`assertMakerChecker(request.preparedBy, checker.id)` on confirm and reject. The role guard already separates loan ops and supervisor; this is the second guard. The e2e test covers it by inserting a request prepared by Ella.

### D4. Idempotency (R5)
`Idempotency-Key` header is required on prepare and check (missing → 400 problem-details). Table `idempotency_record`: `key`, `endpoint`, `actor_id`, `request_hash`, `state` (`IN_PROGRESS` | `DONE`), `status_code`, `response_body` jsonb, `created_at`, `updated_at`, primary key (`key`, `endpoint`).
1. Insert the record as `IN_PROGRESS` with `ON CONFLICT DO NOTHING` and **commit at once** (no lock is held across the request).
2. If a record already existed: different hash → 422 `/problems/idempotency-key-reused`; same hash and `DONE` → return the stored status and body; same hash and `IN_PROGRESS` → 409 `/problems/idempotency-in-progress` (the client may resend later).
3. When the request ends (success or any 4xx/5xx), update the record to `DONE` with the status and body.
4. Stale rows: an `IN_PROGRESS` row older than 30 s (beyond both timeouts) is treated as crashed; the same key may then take it over and run again. This is safe because every confirm step is idempotent (D5).
A failed confirm is stored as `DONE` 503, so resending the same key replays the 503; the Retry button always sends a new key.

### D5. Confirm steps
Each step is idempotent:
1. Transaction: lock the application and the open request (`FOR UPDATE`), check status `PENDING_CHECKER`, request `PENDING` or `CONFIRMING`, maker-checker; if `attempt_started_at` is set and under 30 s old, refuse with 409 `/problems/booking-in-progress` (another attempt is running); otherwise set the request to `CONFIRMING` and `attempt_started_at = now()`; commit. This makes concurrent confirms deterministic: the second one gets 409 here.
2. `coreBanking.openAccount({ applicationRef, principal, schedule })`, outside any transaction, with a timeout race (`CORE_TIMEOUT_MS`, default 2000). Keyed by `applicationRef`, so a repeat returns the same account.
3. Insert `loan_account` and `installment` rows with `ON CONFLICT (application_id) DO NOTHING`, then re-read.
4. `disbursement.pay({ loanAccountNumber, netAmount })`, keyed by account number, same timeout race.
5. Transaction: insert `disbursement` with `ON CONFLICT (loan_account_id) DO NOTHING` and re-read; mark the request `COMPLETED`; `transition()` to `DISBURSED`; history. Clear `attempt_started_at`. If the case is already `DISBURSED`, return 409 `/problems/invalid-status`.
If step 2 or 4 fails: `attempt_started_at` is cleared, the request stays `CONFIRMING` (so no reject or re-prepare can orphan an account or payout), `last_error` is set, a "Booking failed: <reason>" history row is written (actor = checker, from = to = `PENDING_CHECKER`), and the response is 503 `/problems/service-unavailable`. A retry with a new key runs immediately (no wait, since the attempt marker is cleared), starts at step 1 and skips work already done. A crashed confirm is recovered the same way after 30 s.
Once the account exists, the booking can only go forward (retry); rejecting it would need a reversal, which is out of scope.

### D6. Money (R1, R2)
`price()` and `buildSchedule()` from the engine; the schedule's sum of installments must equal `total_repayable_centavos` (asserted before insert). Disbursed net amount = principal − processing fee (2%). All jsonb money values are integers.

### D7. Ports
`packages/contracts`: `interface CoreBanking { openAccount(req): Promise<{ accountNumber: string }> }`, `interface Disbursement { pay(req): Promise<{ reference: string }> }`, `class ServiceUnavailableError`. Simulators in `packages/base/booking/simulators/`, in-memory store, mode from `CORE_BANKING_MODE` / `DISBURSEMENT_MODE`. Account numbers `LN-<application reference digits>`; disbursement references `DSB-<same>`.

### D8. Switch endpoints
Same as the bureau switch (any signed-in staff, demo tool, documented). Unknown mode → 422.

### D9. Offer acceptance
No borrower app, so the borrower's acceptance and e-sign are assumed once the loan is approved. Recorded in CONTEXT Assumptions and the design notes' deferrals.

## Risks
- Concurrency limits (for CONTEXT): one open booking request per case; one confirm in flight per case; a crashed attempt (marker never cleared) is retryable after 30 s; a failed attempt is retryable at once; after any failed confirm, even a core outage where no account was opened, the booking can only be retried, not rejected (accepted for the demo); idempotency keys are per endpoint.
- Simulators keep state in memory: after an API restart, a retry may create a new simulated account number. Acceptable for the demo; documented as a limitation.
- Archive order: foundation → decision-engine → decisioning → review-approval → booking. The `loan-application` MODIFIED delta needs the earlier ones archived first.

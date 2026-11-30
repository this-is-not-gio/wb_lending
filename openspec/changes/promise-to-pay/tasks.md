# Tasks

## 1. Contracts and pure rules
- [ ] 1.1 Shared types: `PromiseStatus` (`OPEN` | `KEPT` | `BROKEN`), `PromiseView`, `RecordPromiseBody`; add `promise` and `escalated` to `CollectionsQueueRow` and `promises` to `CollectionAccountView`
- [ ] 1.2 `collections/promise-rules.ts`: `PROMISE_MAX_DAYS = 14`, `promiseStatus(...)`, `promiseRules(...)` checking in the order not-delinquent → promise-open → promise-amount → promise-date
- [ ] 1.3 Unit tests for status: OPEN on payBy; BROKEN on payBy + 1; KEPT when the overdue amount drops by ≥ the amount, even after payBy; a drop smaller than the amount does not count as KEPT
- [ ] 1.4 Unit tests for rules: amount 0 and overdue + 1 refused, exactly overdue accepted; dates −1 and +15 refused, 0 and +14 accepted; latest OPEN refused, latest BROKEN and KEPT allowed; DPD 0 reported first

## 2. Schema and seed
- [ ] 2.1 Migration `PromiseToPay`: `promise_to_pay` table, `CHECK (amount_centavos > 0)`, index, `forbid_history_change()` trigger, working `down`
- [ ] 2.2 `PromiseToPay` entity (bigint-centavos transformer); register it in the module
- [ ] 2.3 `seedLornaPromise` (idempotent; recorded at today − 10, payBy today − 3), called from `apps/api/src/cli/seed.ts` after the C2 seed step

## 3. API
- [ ] 3.1 `CollectionsService.recordPromise(id, actor, body)`: in a transaction, lock `loan_account`, derive the latest status, apply `promiseRules`, insert the promise plus a `PROMISE_RECORDED` activity-history row; 404 when the loan is unknown
- [ ] 3.2 `POST /collections/accounts/:id/promises` (201); controller validation gives 400 for a non-integer or non-numeric amount, a missing field, or a malformed or impossible date
- [ ] 3.3 Queue rows gain `promise` and `escalated` (from one latest-promise-per-loan query); the account view gains `promises`, newest first, with the recorder's name

## 4. e2e tests (`apps/api/test/promise-to-pay.spec.ts`)
- [ ] 4.1 Recorded promise: 201 OPEN, first in the view with Jun Ramos as recorder, one `PROMISE_RECORDED` history row
- [ ] 4.2 400 cases (`"abc"`, `100.5`, `"next week"`) with nothing stored; loan officer and approver get 403
- [ ] 4.3 Amount edges (0, overdue + 1 give 422 `/problems/promise-amount`; exactly overdue gives 201)
- [ ] 4.4 Date edges −1 / 0 / +14 / +15, each on its own delinquent test loan with no promise, so the result does not depend on test order
- [ ] 4.5 A second OPEN promise gives 422 `/problems/promise-open` and the count stays the same; a new promise on Lorna (BROKEN) gives 201
- [ ] 4.6 A current loan gives 422 `/problems/not-delinquent`; an unknown loan gives 404
- [ ] 4.7 A promise at 21:15 Manila gives 201; with 2 contacts today, a promise followed by a contact is accepted and the view reports 3 contacts today
- [ ] 4.8 Status by clock: an OPEN promise becomes BROKEN the day after payBy; raising `paid_centavos` by ≥ the amount gives KEPT
- [ ] 4.9 Seeded queue: Lorna has a BROKEN promise with `escalated` true; Teresa has `promise` null and `escalated` false; a direct UPDATE or DELETE on `promise_to_pay` is refused
- [ ] 4.10 Reset the clock in `afterEach`; the C1 and C2 suites stay green

## 5. Backoffice
- [ ] 5.1 API client `recordPromise(id, body)`; peso-to-centavo helper using string parsing, with a unit test ("1,234.50" → 123450)
- [ ] 5.2 `PromisePanel` (list with status badges) and `RecordPromiseForm` with a server action; the form is hidden when the latest promise is OPEN; refusal detail shown inline
- [ ] 5.3 Queue: "Escalated" badge and promise status column
- [ ] 5.4 Component tests: Lorna's row shows the Escalated badge; with an OPEN latest promise, no form is rendered and Open is shown

## 6. Docs and verification
- [ ] 6.1 CONTEXT.md assumptions: KEPT is measured against the overdue amount when the promise was recorded (no repayment posting; new installments can mask payments); KEPT and BROKEN are derived, so they write no history rows; a promise is not a contact; Lorna's seeded promise is tied to the seed date
- [ ] 6.2 `docs/AI_LOG.md` entry: the service-level lock replaces the epic's partial unique index (status is derived), plus any corrections made during the build
- [ ] 6.3 `pnpm lint`, `pnpm test`, the backoffice tsc check and the API e2e suite all pass

## Workflow follow-up
- proposal-verifier → apply (builder worktree) → spec-review → code-review → archive → draft PR

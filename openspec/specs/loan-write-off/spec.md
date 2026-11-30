# loan-write-off Specification

## Purpose

Let a loan that cannot be cured be written off. Collections recommends it at DPD ≥ 120, a different person approves it within their authority, and recoveries are tracked afterwards (LND-CLX-008).

## Requirements

### Requirement: Recommend a write-off
`POST /collections/accounts/:id/write-offs` `{ reason }` SHALL let a `COLLECTIONS` user create a request with status `RECOMMENDED`. The request records the recommender and the written-off amount, which is the loan's outstanding principal at that moment. An activity-history row is written, and the response is 201.

#### Scenario: Arnel recommended
- **GIVEN** Arnel Pascual's loan at 128 DPD
- **WHEN** Jun Ramos recommends a write-off with reason "No contact for 90 days"
- **THEN** the response is 201 with status `RECOMMENDED`, Jun Ramos as recommender, and an amount equal to the outstanding principal

### Requirement: Recommendation eligibility and access
A recommendation SHALL be refused as follows:
- DPD below 120 → 422 `/problems/not-eligible`
- the loan already has a `RECOMMENDED` request or is written off → 422 `/problems/write-off-open`
- the loan has a restructure request in `REQUESTED`, `PROPOSED` or `APPROVED` → 422 `/problems/restructure-open`
- `reason` is not a non-empty string → 400
- the caller is not in the `COLLECTIONS` role → 403

#### Scenario: Below 120 DPD refused
- **WHEN** Jun Ramos recommends a write-off on Lorna Medina's loan at 63 DPD
- **THEN** the response is 422 with `/problems/not-eligible`

#### Scenario: Eligibility edge
- **GIVEN** a loan at 119 DPD and another at 120 DPD
- **WHEN** Jun Ramos recommends a write-off on each
- **THEN** the first gives 422 `/problems/not-eligible` and the second gives 201

#### Scenario: Second recommendation refused
- **GIVEN** Arnel's loan has a RECOMMENDED request
- **WHEN** Jun Ramos recommends again
- **THEN** the response is 422 with `/problems/write-off-open`

#### Scenario: Active restructure blocks a recommendation
- **GIVEN** a loan at 120 DPD or more with a PROPOSED restructure request
- **WHEN** Jun Ramos recommends a write-off on it
- **THEN** the response is 422 with `/problems/restructure-open`

#### Scenario: Other roles cannot recommend
- **WHEN** an approver or a loan officer recommends a write-off
- **THEN** the response is 403

### Requirement: Approval by someone else within authority
`POST /collections/write-offs/:id/approve` SHALL be refused, leaving the request unchanged, as follows:
- by the recommender, whatever their role: 403 `/problems/same-maker-checker`, checked first
- by any other non-approver: 403
- not `RECOMMENDED`: 409 `/problems/invalid-transition`
- amount above the approver's limit, or the loan's grade not in the approver's grades: 403 `/problems/authority-breach` with reason `ABOVE_AUTHORITY` or `GRADE_NOT_ALLOWED`

#### Scenario: Recommender cannot approve
- **GIVEN** Arnel's request RECOMMENDED by Jun Ramos
- **WHEN** Jun Ramos approves it
- **THEN** the response is 403 with `/problems/same-maker-checker`, and the request stays `RECOMMENDED`

#### Scenario: Other non-approvers refused
- **WHEN** a loan officer approves a RECOMMENDED request
- **THEN** the response is 403

#### Scenario: Above authority blocked
- **GIVEN** a RECOMMENDED request whose amount is above the approver's limit
- **WHEN** the approver approves it
- **THEN** the response is 403 with `/problems/authority-breach` and reason `ABOVE_AUTHORITY`, and the request stays `RECOMMENDED`

#### Scenario: Grade not allowed blocked
- **GIVEN** a RECOMMENDED request on a loan whose grade is not in the approver's grades
- **WHEN** the approver approves it
- **THEN** the response is 403 with `/problems/authority-breach` and reason `GRADE_NOT_ALLOWED`, and the request stays `RECOMMENDED`

#### Scenario: Approving twice refused
- **GIVEN** a WRITTEN_OFF request
- **WHEN** Rina Aquino approves it again
- **THEN** the response is 409 with `/problems/invalid-transition`

### Requirement: Written-off loan
On an allowed approval, the request SHALL become `WRITTEN_OFF` with the approver and the time, and an activity-history row is written. A written-off loan SHALL be excluded from the collector queue and the summary. New contacts, promises and restructure requests on it SHALL be refused with 422 `/problems/written-off`.

#### Scenario: Arnel written off
- **GIVEN** Arnel's request RECOMMENDED by Jun Ramos
- **WHEN** Rina Aquino approves it
- **THEN** the response is 200 with status `WRITTEN_OFF`, Arnel is no longer in the collector queue, and the 90+ summary count drops by one

#### Scenario: No collections work after write-off
- **GIVEN** Arnel's loan is written off
- **WHEN** Jun Ramos logs a call, records a promise or creates a restructure request on it
- **THEN** each response is 422 with `/problems/written-off`

### Requirement: Reject a recommendation
`POST /collections/write-offs/:id/reject` `{ reason }` SHALL let the `APPROVER` role move a `RECOMMENDED` request to `REJECTED`, with an activity-history row. An empty reason gives 400. Any other status gives 409 `/problems/invalid-transition`. A rejected request no longer blocks a new recommendation.

#### Scenario: Rejected then re-recommended
- **GIVEN** a RECOMMENDED request on Arnel's loan
- **WHEN** Rina Aquino rejects it with reason "Try agency first"
- **THEN** it is `REJECTED`, and Jun Ramos can recommend again

#### Scenario: Reject refusals
- **WHEN** Rina Aquino rejects with an empty reason, or rejects a WRITTEN_OFF request
- **THEN** the responses are 400 and 409 `/problems/invalid-transition`

### Requirement: Record a recovery
`POST /collections/write-offs/:id/recoveries` `{ amountCentavos, receivedOn, note }` SHALL let a `COLLECTIONS` user add an append-only recovery to a `WRITTEN_OFF` request, with an activity-history row. The request then shows the recovered total and the remaining amount (written off − recovered).

#### Scenario: Recovery recorded
- **GIVEN** Arnel's write-off of amount A with nothing recovered
- **WHEN** Jun Ramos records a recovery of ₱15,000.00
- **THEN** the response is 201, and the request shows recovered ₱15,000.00 and remaining A − ₱15,000.00

### Requirement: Recovery input and idempotency
A recovery SHALL be refused as follows:
- no `Idempotency-Key` → 400
- `amountCentavos` is not a positive integer, or `receivedOn` is not a date on or before the business date → 400
- the amount exceeds the remaining amount → 422 `/problems/recovery-exceeds-balance`
- the request is not `WRITTEN_OFF` → 409 `/problems/invalid-transition`
- the caller is not in the `COLLECTIONS` role → 403

A repeated key SHALL return the original response and record one recovery.

#### Scenario: Over-recovery refused
- **GIVEN** a write-off with ₱1,000.00 remaining
- **WHEN** a recovery of ₱1,000.01 is recorded
- **THEN** the response is 422 with `/problems/recovery-exceeds-balance`

#### Scenario: Recovery before write-off refused
- **WHEN** a recovery is recorded on a RECOMMENDED request
- **THEN** the response is 409 with `/problems/invalid-transition`

#### Scenario: Repeat key
- **GIVEN** a recovery recorded with key K
- **WHEN** the same recovery is sent again with key K
- **THEN** the response equals the original and one recovery exists

#### Scenario: Invalid recovery input
- **WHEN** a recovery has amount 0, amount 15.5, no key, or a future `receivedOn`
- **THEN** each response is 400 and nothing is recorded

#### Scenario: Other roles cannot record recoveries
- **WHEN** an approver records a recovery
- **THEN** the response is 403

### Requirement: Write-off reads
`GET /collections/write-offs?status=` and `GET /collections/write-offs/:id` SHALL return requests with:
- borrower and account
- reason, status and amount
- recommender and approver names
- the time of each transition
- the recoveries, the recovered total and the remaining amount

Both are available to the `COLLECTIONS` and `APPROVER` roles; other roles get 403. The C2 loan view SHALL include the loan's latest request, or null.

#### Scenario: Approver sees recommendations
- **GIVEN** Arnel's request is RECOMMENDED
- **WHEN** Rina Aquino lists `status=RECOMMENDED`
- **THEN** Arnel's request is listed with its amount and Jun Ramos as recommender

#### Scenario: Loan officer refused
- **WHEN** a loan officer lists write-offs
- **THEN** the response is 403

### Requirement: Write-off screens
The backoffice SHALL provide:
- on the loan page, a Recommend write-off action, shown at DPD ≥ 120
- a Write-offs list for the collections role, with a Record recovery form on written-off rows
- for the approver role, a Write-offs approvals tab with Approve and Reject

API refusals are shown inline. Hiding actions is cosmetic only.

#### Scenario: Approver tab
- **GIVEN** Arnel's request is RECOMMENDED
- **WHEN** Rina Aquino signs in
- **THEN** the sidebar has a Write-offs entry, and the tab lists Arnel's request with Approve and Reject

#### Scenario: Refusal shown inline
- **GIVEN** the approve call returns `/problems/authority-breach`
- **WHEN** the tab renders the result
- **THEN** the problem detail and the credit-committee hint are shown on that row

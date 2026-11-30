# referral-review Specification

## Purpose

Let a loan officer recommend an outcome for a referred case and an approver act on it within their authority, with maker-checker and a full audit trail.

## Requirements

### Requirement: Officer recommends on a referred case
A loan officer SHALL be able to recommend `APPROVE`, `DECLINE` or `COUNTER_OFFER` for a `REFERRED` case with a recommendation reason code and an optional note. The case SHALL move to `PENDING_APPROVAL`.

#### Scenario: F2 counter-offer
- **GIVEN** Joel Reyes's case is `REFERRED` (612 C)
- **WHEN** Paolo Tan recommends `COUNTER_OFFER` ₱120,000.00 over 36 months with reason `RR_REDUCED_EXPOSURE`
- **THEN** the response is 200 with status `PENDING_APPROVAL`, and the recommendation shows amount 12000000 centavos, tenor 36 and the reason code

#### Scenario: Reason code required
- **WHEN** Paolo recommends `APPROVE` on a referred case without a reason code
- **THEN** the response is 422 problem-details and the status stays `REFERRED`

#### Scenario: Other needs a note
- **WHEN** Paolo recommends with reason `RR_OTHER` and no note
- **THEN** the response is 422 problem-details

#### Scenario: Counter-offer outside product limits
- **WHEN** Paolo recommends `COUNTER_OFFER` ₱10,000.00 over 36 months
- **THEN** the response is 422 problem-details naming the amount limit

#### Scenario: Counter-offer above requested amount
- **WHEN** Paolo recommends `COUNTER_OFFER` ₱250,000.00 on Joel's ₱200,000.00 case
- **THEN** the response is 422 problem-details

#### Scenario: Recommendation on wrong status
- **WHEN** Paolo recommends on an `APPROVED` or `PENDING_APPROVAL` case
- **THEN** the response is 409 problem-details

#### Scenario: Only officers recommend
- **WHEN** Rina Aquino, Marco Bautista or Ella Reyes calls the recommendation endpoint
- **THEN** each gets 403 problem-details

### Requirement: Approver acts on a pending case
An approver SHALL be able to `APPROVE`, `DECLINE` or `RETURN` a `PENDING_APPROVAL` case. Approve SHALL move it to `APPROVED` with the recommended terms; decline SHALL move it to `DECLINED`; return SHALL move it back to `REFERRED` and requires a note.

#### Scenario: F2 approval of the counter-offer
- **GIVEN** Joel's case is `PENDING_APPROVAL` with Paolo's counter-offer ₱120,000.00 / 36
- **WHEN** Rina approves
- **THEN** status is `APPROVED` and `approvedTerms` is amount 12000000, tenor 36, grade `C`, with an integer `monthlyPaymentCentavos`

#### Scenario: Decline
- **WHEN** Rina declines a pending case
- **THEN** status is `DECLINED`

#### Scenario: Return to officer
- **WHEN** Rina returns a pending case with note "Need payslip"
- **THEN** status is `REFERRED` and Paolo can recommend again

#### Scenario: Return needs a note
- **WHEN** Rina returns without a note
- **THEN** the response is 422 problem-details

#### Scenario: Approve a decline recommendation
- **GIVEN** Paolo recommended `DECLINE` on a case, so it is `PENDING_APPROVAL`
- **WHEN** Rina approves
- **THEN** the response is 422 problem-details, the status is still `PENDING_APPROVAL`, and she can still decline or return it

#### Scenario: Only approvers act
- **WHEN** Paolo, Marco or Ella calls the approval endpoint
- **THEN** each gets 403 problem-details

#### Scenario: Approval on wrong status
- **WHEN** Rina acts on a `REFERRED` case
- **THEN** the response is 409 problem-details

#### Scenario: Two approvals at once
- **WHEN** two approve requests for the same pending case arrive together
- **THEN** one returns 200, the other 409, and there is exactly one approval action

### Requirement: Authority limit enforced in the backend
Approving SHALL be refused when the approved amount is above the approver's limit or the grade is not in their allowed grades. The refusal SHALL be 403 problem-details with type `/problems/authority-breach`, reason `ABOVE_AUTHORITY`, `GRADE_NOT_ALLOWED` or `NO_GRADE` (the case has no grade) and hint "Route to credit committee.", and the case SHALL stay `PENDING_APPROVAL` with nothing recorded.

#### Scenario: Above authority
- **GIVEN** Rina's limit is set to ₱100,000.00 in the test database and Joel's pending counter-offer is ₱120,000.00
- **WHEN** Rina approves
- **THEN** the response is 403 with type `/problems/authority-breach`, reason `ABOVE_AUTHORITY` and the hint, the status is still `PENDING_APPROVAL`, and no review action or history row is written

#### Scenario: Grade not allowed
- **GIVEN** Rina's allowed grades are set to `A` and `B` in the test database
- **WHEN** Rina approves Joel's grade C case
- **THEN** the response is 403 with reason `GRADE_NOT_ALLOWED`

#### Scenario: Approval of an ungraded referral
- **GIVEN** Maria Santos was referred with `BUREAU_UNAVAILABLE` (no grade) and Paolo recommended `APPROVE`
- **WHEN** Rina approves
- **THEN** the response is 403 with reason `NO_GRADE` and the hint, and the status is still `PENDING_APPROVAL`

#### Scenario: Ungraded referral can be declined
- **GIVEN** the same ungraded pending case
- **WHEN** Rina declines
- **THEN** status is `DECLINED`

#### Scenario: Within authority
- **GIVEN** Paolo recommended `APPROVE` on Liza Fernandez's ₱400,000.00 grade B case
- **WHEN** Rina (₱1,000,000, grades A–C) approves it
- **THEN** status is `APPROVED`

### Requirement: Maker-checker on review
The staff member who made the live recommendation SHALL NOT approve or decline that case, whatever their role. The refusal SHALL be 403 problem-details with type `/problems/maker-checker`.

#### Scenario: Recommender cannot approve
- **GIVEN** a pending case whose live recommendation was made by Rina (inserted by the test)
- **WHEN** Rina approves it
- **THEN** the response is 403 with type `/problems/maker-checker`, the status is unchanged, and no review action or history row is written

### Requirement: Approved terms on the case
`GET /applications/:id` SHALL include `approvedTerms` (amount, tenor, grade, monthly payment in centavos) for an `APPROVED` case, and null otherwise. A case auto-approved by decisioning SHALL use its requested terms and decision grade.

#### Scenario: Auto-approved F1
- **WHEN** staff open Maria Santos's auto-approved case
- **THEN** `approvedTerms` is amount 15000000, tenor 24, grade `A`

#### Scenario: Not approved
- **WHEN** staff open a `REFERRED` case
- **THEN** `approvedTerms` is null

### Requirement: Review trail is append-only and in history
Every recommendation, approver action and credit committee outcome SHALL be stored as a review action that cannot be changed or deleted, and each status change SHALL write one history row with the actor and from→to. A committee outcome is stored as an approval review action whose actor is the member whose vote resolved the case, with the outcome and a reference to the committee resolution.

#### Scenario: F2 history
- **WHEN** Paolo counter-offers and Rina approves Joel's case
- **THEN** history ends with "Recommended: COUNTER_OFFER" (Paolo Tan, `REFERRED`→`PENDING_APPROVAL`) and "Approved" (Rina Aquino, `PENDING_APPROVAL`→`APPROVED`), and `GET /applications/:id` lists both review actions

#### Scenario: Database rejects review edits
- **WHEN** an UPDATE or DELETE is run on the review action table
- **THEN** the database raises an append-only error

#### Scenario: Committee outcome in the review trail
- **WHEN** Maria Villareal's vote reaches the committee quorum
- **THEN** a review action of kind approval is stored with Maria as actor and outcome approved, and history ends with "Committee approved: quorum 2 reached" (Maria Villareal, `PENDING_COMMITTEE`→`APPROVED`)

### Requirement: Review panel in the case view
The backoffice case page SHALL show the review trail; a recommendation form for the officer on a `REFERRED` case (with a monthly payment preview for a counter-offer); and approve, decline and return buttons for the approver on a `PENDING_APPROVAL` case. An authority or maker-checker refusal SHALL be shown with its reason and hint.

#### Scenario: Blocked approval shown
- **WHEN** the API refuses Rina's approval with `ABOVE_AUTHORITY`
- **THEN** the page shows "Above your approval authority. Route to credit committee." and the case stays pending

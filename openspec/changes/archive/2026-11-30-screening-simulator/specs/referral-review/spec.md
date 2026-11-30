## ADDED Requirements

### Requirement: Approval requires a completed screen
The backend SHALL refuse to approve a case (by an approver or by credit committee) when its latest screening check is unavailable (422 `SCREENING_REQUIRED`), is a sanctions match (422 `SANCTIONS_MATCH`), or is a manual clearance recorded by the approving person (422 `SAME_PERSON_CLEARANCE`). A case with no screening check SHALL be treated as screened. Decline and return SHALL never be blocked by screening.

#### Scenario: Held case cannot be approved
- **GIVEN** Maria's case was referred with `AML_UNAVAILABLE`
- **WHEN** Rina approves it
- **THEN** the response is 422 `SCREENING_REQUIRED` and the case stays in its status

#### Scenario: Approved after a clear re-screen
- **GIVEN** the held case was re-screened and is clear
- **WHEN** Rina approves it
- **THEN** the approval succeeds

#### Scenario: Match blocks approval
- **GIVEN** a re-screen of the case returned a match
- **WHEN** Rina approves it
- **THEN** the response is 422 `SANCTIONS_MATCH`, and declining the case still succeeds

#### Scenario: Clearer cannot approve
- **GIVEN** Rina recorded the manual clearance
- **WHEN** Rina approves the case
- **THEN** the response is 422 `SAME_PERSON_CLEARANCE`

#### Scenario: Committee path is gated
- **GIVEN** a held case routed to credit committee
- **WHEN** the committee reaches an approving quorum
- **THEN** approval is refused with `SCREENING_REQUIRED` and the case is not approved

### Requirement: Reviewer actions on a held case
Loan officers and approvers SHALL be able to re-run screening (`POST /applications/:id/screening`) and record a manual clearance (`POST /applications/:id/screening/manual-clearance`) on referred, pending-approval and committee cases; other roles SHALL get 403 and other statuses 409. Each action SHALL store an append-only screening check and an activity-history row, and SHALL NOT change the case status or the decision record.

#### Scenario: Re-run while still down
- **GIVEN** screening is still in `OUTAGE`
- **WHEN** Paolo re-runs screening
- **THEN** a check `UNAVAILABLE` is stored, the history says "AML screening re-run: unavailable" and the case stays held

#### Scenario: Re-run after restore
- **GIVEN** screening is `NORMAL`
- **WHEN** Paolo re-runs screening on Maria's held case
- **THEN** a clear check is stored and the case status is unchanged

#### Scenario: Other roles refused
- **WHEN** Marco (loan operations) re-runs screening
- **THEN** the response is 403

### Requirement: Manual clearance rules
A manual clearance SHALL require a note of 10 to 500 characters and SHALL be accepted only while the latest screening check is unavailable; a sanctions match can never be cleared by hand.

#### Scenario: Manual clearance needs a note
- **WHEN** Paolo records a manual clearance without a note
- **THEN** the response is 400 and nothing is stored

#### Scenario: A match cannot be cleared by hand
- **GIVEN** the latest check is a match
- **WHEN** Rina records a manual clearance
- **THEN** the response is 409 and nothing is stored

# credit-committee Specification

## Purpose

TBD - created by archiving change credit-committee. Update Purpose after archive.

## Requirements

### Requirement: Route a blocked approval to committee
An approver SHALL be able to route a `PENDING_APPROVAL` case to credit committee, with a note, only when that approver's own approval of the recommended terms is blocked (`ABOVE_AUTHORITY`, `GRADE_NOT_ALLOWED` or `NO_GRADE`). The case SHALL move to `PENDING_COMMITTEE`. Routing a case the approver may approve SHALL be refused with 422, routing without a note with 422, routing a case in another status with 409, and other roles with 403.

#### Scenario: Bureau outage case routed
- **GIVEN** a case referred during a credit bureau outage (no score, no grade) and Paolo Tan recommended approval
- **WHEN** Rina Aquino routes it to committee with the note "No bureau score; needs committee"
- **THEN** the status is `PENDING_COMMITTEE` and the activity history shows Rina's routing with her note

#### Scenario: Within authority is not routed
- **GIVEN** Joel Reyes's case is `PENDING_APPROVAL` at ₱120,000.00 grade C
- **WHEN** Rina routes it to committee
- **THEN** the response is 422 and the status stays `PENDING_APPROVAL`

#### Scenario: Above authority routed
- **GIVEN** Rina's authority limit is lowered below the recommended amount
- **WHEN** Rina routes the case with a note
- **THEN** the status is `PENDING_COMMITTEE`

#### Scenario: Only approvers route
- **WHEN** Paolo Tan, Marco Bautista or Ella Reyes routes a case to committee
- **THEN** each gets 403 problem-details

#### Scenario: Routing needs a note
- **WHEN** Rina routes the bureau outage case without a note
- **THEN** the response is 422 and the status stays `PENDING_APPROVAL`

#### Scenario: Only pending approval cases are routed
- **WHEN** Rina routes a `REFERRED` or `APPROVED` case
- **THEN** the response is 409 and the status is unchanged

### Requirement: Committee voting
Committee members SHALL each vote once on a `PENDING_COMMITTEE` case: `APPROVE`, `APPROVE_WITH_CONDITIONS` (conditions required) or `DECLINE` (note required). Votes SHALL be append-only. A second vote by the same member SHALL be refused with 409, a vote by a staff member who is not a committee member with 403, a vote by the officer who made the live recommendation with 403 (maker-checker), and a vote on a case in another status with 409.

#### Scenario: Member votes
- **GIVEN** the bureau outage case is `PENDING_COMMITTEE`
- **WHEN** Jose Santos votes `APPROVE_WITH_CONDITIONS` with "Re-pull bureau report before release"
- **THEN** the vote is stored, the case shows 1 of 3 voted and 1 approval, and the activity history records the vote

#### Scenario: One vote per member
- **WHEN** Jose votes again
- **THEN** the response is 409 and his first vote stands

#### Scenario: Conditions and decline need text
- **WHEN** a member votes `APPROVE_WITH_CONDITIONS` without conditions, or `DECLINE` without a note
- **THEN** the response is 422

#### Scenario: Non-members cannot vote
- **WHEN** Paolo Tan or Marco Bautista votes
- **THEN** each gets 403 problem-details

#### Scenario: Recommending officer cannot vote
- **GIVEN** a committee member made the live recommendation on the case
- **WHEN** that member votes
- **THEN** the response is 403 problem-details and no vote is stored

#### Scenario: No vote outside committee
- **WHEN** Jose votes on a `PENDING_APPROVAL` or `APPROVED` case
- **THEN** the response is 409

#### Scenario: Votes cannot be edited
- **WHEN** a stored vote or committee resolution is updated or deleted in the database
- **THEN** the database rejects it

### Requirement: Quorum resolves the case
The committee SHALL approve a case when approvals (with or without conditions) reach the quorum of 2, and decline it once the quorum is out of reach. Approved terms SHALL be the recommended amount and tenor with the decision grade, or grade E when there is none. The resolution SHALL store the outcome, conditions and generated minutes, and the case SHALL move to `APPROVED` or `DECLINED` with an activity history row.

#### Scenario: Quorum reached
- **GIVEN** Jose voted `APPROVE_WITH_CONDITIONS`
- **WHEN** Maria Villareal votes `APPROVE`
- **THEN** the case is `APPROVED` with the recommended terms, approved grade E, and minutes naming both votes, quorum 2 and Jose's condition

#### Scenario: Quorum out of reach
- **GIVEN** Jose voted `DECLINE`
- **WHEN** Maria votes `DECLINE`
- **THEN** the case is `DECLINED` and the minutes record both declines

#### Scenario: Approved by committee can be booked
- **GIVEN** the committee approved the case and the borrower accepted the offer and signed the agreement
- **WHEN** Marco Bautista prepares booking and Ella Reyes confirms
- **THEN** the loan is booked at grade E pricing

### Requirement: Committee on the case and agenda
Viewing a case SHALL include its committee details: who routed it, when and why, the quorum, each member with their vote, conditions or note and time, and the resolution with minutes. Approvers SHALL be able to list the committee agenda: cases waiting for committee and recently resolved ones, with votes so far. Other roles SHALL be refused the agenda.

#### Scenario: Agenda for approvers
- **GIVEN** one case waiting for committee with one vote
- **WHEN** Maria requests the committee agenda
- **THEN** the case is listed with 1 approval of quorum 2 and status `PENDING_COMMITTEE`

#### Scenario: Agenda refused to other roles
- **WHEN** Paolo, Marco or Ella requests the agenda
- **THEN** each gets 403 problem-details

### Requirement: Credit committee screen
The backoffice SHALL have a credit committee screen for approvers with the agenda table, the committee pack of the selected case (request, monthly repayment, score and grade or "No score: credit bureau unavailable", triggers, officer recommendation, routing note), a votes card with vote actions for a member who has not voted, and the minutes once resolved. The sidebar SHALL show "Credit committee" to approvers only.

#### Scenario: Member votes from the screen
- **WHEN** Jose opens Credit committee and selects the waiting case
- **THEN** he sees the pack, 0 of 3 voted, and the three vote actions; after approving with conditions the votes card shows his vote

#### Scenario: Voted member sees no actions
- **WHEN** Jose opens the case again after voting
- **THEN** no vote actions are shown

#### Scenario: Minutes shown after resolution
- **WHEN** the quorum is reached and a member opens the case
- **THEN** the minutes card is shown

#### Scenario: Nothing on the agenda
- **WHEN** no case has been routed to committee
- **THEN** the screen says "No committee cases"

### Requirement: Route from the case page
On a `PENDING_APPROVAL` case whose approval was refused with an authority breach (`ABOVE_AUTHORITY`, `GRADE_NOT_ALLOWED` or `NO_GRADE`), the case page SHALL offer the approver "Route to committee" with a note. A `PENDING_COMMITTEE` case SHALL show the votes against quorum and a link to the committee screen. A `PENDING_COMMITTEE` case SHALL sit in the approvers' work queue at the Approval stage with a committee SLA.

#### Scenario: Blocked approval offers routing
- **WHEN** Rina tries to approve the bureau outage case and is blocked
- **THEN** the page shows the reason and a "Route to committee" action

#### Scenario: Waiting case on the case page
- **WHEN** staff open a `PENDING_COMMITTEE` case
- **THEN** the page shows "Credit committee: 1 of 2 approvals" and "Open committee"

#### Scenario: Committee case in the approver queue
- **WHEN** Rina opens My queue
- **THEN** the `PENDING_COMMITTEE` case is listed at the Approval stage with owner Credit committee and a 48h SLA

### Requirement: Automatic routing above the committee threshold
When a loan officer recommends APPROVE or COUNTER_OFFER on a `REFERRED` case and the recommended amount is above ₱1,000,000.00 (100,000,000 centavos), the system SHALL move the case directly to `PENDING_COMMITTEE`, record a committee case with reason `ABOVE_COMMITTEE_THRESHOLD` routed by the officer, and write one activity-history row. A DECLINE recommendation SHALL go to `PENDING_APPROVAL` as before. An amount of exactly ₱1,000,000.00 SHALL NOT be routed automatically.

#### Scenario: Home loan goes to committee
- **GIVEN** Carmen Lagman's ₱4,500,000.00 home loan is `REFERRED`
- **WHEN** Paolo Tan recommends approval with a reason
- **THEN** the status is `PENDING_COMMITTEE`, the committee agenda lists the case with reason "above committee threshold", and the activity history shows `REFERRED → PENDING_COMMITTEE` by Paolo

#### Scenario: Counter-offer below the threshold goes to an approver
- **GIVEN** a `REFERRED` case requesting ₱1,200,000.00
- **WHEN** Paolo counter-offers ₱900,000.00
- **THEN** the status is `PENDING_APPROVAL`

#### Scenario: Exactly the threshold goes to an approver
- **WHEN** Paolo recommends approval of a ₱1,000,000.00 case
- **THEN** the status is `PENDING_APPROVAL`

#### Scenario: Decline above the threshold goes to an approver
- **WHEN** Paolo recommends declining Carmen's case
- **THEN** the status is `PENDING_APPROVAL`

#### Scenario: The officer cannot vote
- **GIVEN** Carmen's case was routed automatically
- **WHEN** Paolo votes on it
- **THEN** the response is 403

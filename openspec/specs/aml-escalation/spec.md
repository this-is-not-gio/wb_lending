# aml-escalation Specification

## Purpose

Hand every sanctions-driven decline to Compliance as a read-only AML escalation, as PRD flow F6 step 2 describes, without changing the decline.

## Requirements

### Requirement: Sanctions decline creates an AML escalation
When an automated decision declines with reason `KO_SANCTIONS`, the system SHALL record one AML escalation for the application, holding the decision record reference, the screening result and the reason codes, and SHALL write an activity-history row by the Decision engine with action "Escalated to Compliance (AML)". The application status SHALL remain `DECLINED`.

#### Scenario: F6 Ramon Cruz is escalated
- **GIVEN** Ramon Cruz with a sanctions match, ₱50,000.00
- **WHEN** his application is decided
- **THEN** the status is `DECLINED` with `KO_SANCTIONS`, one AML escalation exists for it with the screening result, and history shows the escalation row by Decision engine

#### Scenario: Several knockouts still escalate once
- **GIVEN** a 20-year-old applicant with a sanctions match
- **WHEN** the application is decided
- **THEN** it is declined with `KO_AGE` and `KO_SANCTIONS` and exactly one AML escalation exists

#### Scenario: Other declines are not escalated
- **WHEN** an application is declined only for `KO_AGE`, `KO_DEFAULT` or `SCORE_BELOW_CUTOFF`
- **THEN** no AML escalation is recorded

#### Scenario: Escalation and decline commit together
- **GIVEN** the escalation insert fails while a sanctions case is being decided
- **WHEN** the decision transaction ends
- **THEN** no decision record, status change or escalation is stored, and a retry decides afresh

#### Scenario: Deciding twice does not duplicate
- **GIVEN** an escalated application
- **WHEN** the decision is requested again
- **THEN** the existing record is returned and there is still one escalation

### Requirement: Escalations are append-only
AML escalations SHALL NOT be updated or deleted through any API.

#### Scenario: No mutating route
- **WHEN** any role sends PUT, PATCH or DELETE to an escalation
- **THEN** the system responds 404 or 405 and the escalation is unchanged

### Requirement: Compliance lists AML escalations
The system SHALL let only the Compliance role list AML escalations, newest first, each with case reference, applicant name, amount in centavos, screening result, reason codes and escalation time.

#### Scenario: Diane lists escalations
- **WHEN** Diane requests the AML escalation list
- **THEN** Ramon Cruz's case is listed with its reference, ₱50,000.00 as `5000000` centavos, the screening match and `KO_SANCTIONS`

#### Scenario: Other roles refused
- **WHEN** a loan officer, approver, loan operations user, ops supervisor, collections user or tenant administrator requests the list
- **THEN** the system responds 403 with a problem-details body

### Requirement: AML escalations screen and case marker
The backoffice SHALL show Compliance an "AML escalations" screen listing the escalations with a link to each case, and every case with an escalation SHALL show a read-only "Escalated to Compliance" marker with the screening result. The screens SHALL offer Compliance no action that changes a case.

#### Scenario: Diane opens a case from the list
- **WHEN** Diane selects Ramon Cruz in AML escalations
- **THEN** the case page opens with the "Escalated to Compliance" marker and no action buttons

#### Scenario: Borrower sees no internal detail
- **WHEN** the borrower-facing decline text for an escalated case is produced
- **THEN** it is the `KO_SANCTIONS` borrower text and mentions no score, watchlist or escalation

## MODIFIED Requirements

### Requirement: Decision evidence cards
The case page SHALL show, from the stored decision record: an outcome banner; a Decision summary with score, grade, the score position against the decline/refer/approve bands, probability of default, debt-to-income, scorecard and rule-set versions, the reasons and the triggers; a Policy rule results list; a Credit bureau card; a Relationship card; and a Checks table.

#### Scenario: Referred case evidence
- **WHEN** Joel Reyes's referred case renders
- **THEN** the banner says "Referred to human review" with his reasons, the summary shows score 612 and grade C in the refer band, the bureau card shows a thin file, the summary lists his triggers, and the Checks table marks the bureau file as Thin

#### Scenario: Knockout decline is not scored
- **WHEN** the sanctions-hit case renders
- **THEN** the banner says "Auto-declined", the summary says "Not scored" because a knockout ended the pipeline, and the Checks table marks sanctions screening as Match

#### Scenario: Bureau outage
- **GIVEN** a case decided while the bureau was unavailable
- **WHEN** the case page renders
- **THEN** the summary says "Not scored" because the bureau was unavailable, and the bureau card and Checks table show "Unavailable"

#### Scenario: Screening outage
- **GIVEN** a case decided while AML screening was unavailable
- **WHEN** the case page renders
- **THEN** the banner says "Referred to human review", the reasons include "AML screening unavailable: routed to manual review", and the Checks table marks sanctions screening as "Unavailable"

#### Scenario: Rule results
- **WHEN** a decided case renders
- **THEN** each rule shows a passed, failed-knockout or failed-referral icon with its label, value and threshold

## ADDED Requirements

### Requirement: Screening hold on the case page
A case whose latest screening check is unavailable SHALL show the banner "Approval is on hold until AML screening completes" with the actions "Re-run screening" and "Record manual clearance" for loan officers and approvers; a case whose latest check is a match SHALL show "Sanctions match: approval blocked". Each screening check SHALL appear in the activity history.

#### Scenario: Held case
- **GIVEN** a case referred with `AML_UNAVAILABLE`
- **WHEN** Paolo opens it
- **THEN** the hold banner and both actions are shown, and the Approve action is disabled with the same reason

#### Scenario: Manual clearance recorded
- **WHEN** Paolo records a manual clearance with a note
- **THEN** the hold banner is replaced by "Manually cleared by Paolo" with the note, and the history lists the clearance

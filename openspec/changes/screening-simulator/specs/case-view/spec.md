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

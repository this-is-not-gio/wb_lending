## ADDED Requirements

### Requirement: Screening outage routes to manual review
When AML screening is unavailable (outage or timeout) the system SHALL skip the sanctions knockout, still evaluate the others, and SHALL NOT approve. Another failed knockout or a score below the decline cut-off SHALL decline; every other case SHALL be `REFER` with `AML_UNAVAILABLE` ("AML screening unavailable: routed to manual review") added to its triggers, as `BUREAU_UNAVAILABLE` is.

#### Scenario: Outage on a clean applicant
- **GIVEN** Maria Santos's data (approvable) and AML screening unavailable
- **WHEN** the case is decided
- **THEN** the outcome is `REFER` with reason `AML_UNAVAILABLE`, not `APPROVE`, and her score is still recorded

#### Scenario: Outage does not mask another knockout
- **GIVEN** an applicant outside the age range and AML screening unavailable
- **WHEN** the case is decided
- **THEN** the outcome is `DECLINE` with `KO_AGE`

#### Scenario: Outage with a low score
- **GIVEN** an applicant whose score is below the decline cut-off and AML screening unavailable
- **WHEN** the case is decided
- **THEN** the outcome is `DECLINE` with `SCORE_BELOW_CUTOFF`

#### Scenario: Both services unavailable
- **GIVEN** the bureau and AML screening are both unavailable for an otherwise clean applicant
- **WHEN** the case is decided
- **THEN** the outcome is `REFER` with reasons `BUREAU_UNAVAILABLE` and `AML_UNAVAILABLE` and no score

#### Scenario: Sanctions match still declines
- **GIVEN** AML screening is `NORMAL` and the applicant is a sanctions match
- **WHEN** the case is decided
- **THEN** the outcome is `DECLINE` with `KO_SANCTIONS`

### Requirement: Screening result in the decision snapshot
The decision record's input snapshot SHALL store the screening result (available with its match flag, or unavailable). A record without a screening field SHALL be read as available.

#### Scenario: Snapshot records the screening result
- **WHEN** a case is decided while screening is unavailable
- **THEN** the stored decision input shows screening status `UNAVAILABLE`, and an older record without a screening field is still read as available

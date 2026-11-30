## ADDED Requirements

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

## MODIFIED Requirements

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

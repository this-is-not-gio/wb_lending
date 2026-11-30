# credit-decision Specification

## Purpose

Turn an application, its applicant data and the simulated bureau result into a deterministic, explainable credit decision (approve / refer / decline) that can be reproduced from its stored inputs.

## Requirements

### Requirement: Decision order
The system SHALL evaluate a case in this fixed order: (1) policy knockouts; (2) scorecard; (3) decision band; (4) referral triggers. The outcome SHALL be `DECLINE` if any knockout fails; otherwise `DECLINE` if the score is below 600; otherwise `REFER` if any referral trigger fires or the score is 600–699; otherwise `APPROVE`. The scorecard SHALL NOT override a knockout.

#### Scenario: Knockout beats a high score
- **GIVEN** an applicant with a sanctions match whose other data would score 768
- **WHEN** the case is decided
- **THEN** the outcome is `DECLINE` with reason `KO_SANCTIONS`

#### Scenario: Score below decline band
- **GIVEN** an applicant with no knockouts and a score of 590
- **WHEN** the case is decided
- **THEN** the outcome is `DECLINE` with reason `SCORE_BELOW_CUTOFF`

### Requirement: Policy knockouts (rule set v4)
The system SHALL decline when the applicant's age on the decision date is outside 21–65 inclusive (`KO_AGE`), when there is a sanctions or watchlist match (`KO_SANCTIONS`), or when the applicant has an existing default (`KO_DEFAULT`). Every failed knockout SHALL be listed.

#### Scenario: Under-age applicant
- **WHEN** an applicant who is 20 years old on the decision date is decided
- **THEN** the outcome is `DECLINE` with reason `KO_AGE`

#### Scenario: Invalid date of birth
- **WHEN** the date of birth is malformed or not a real calendar date (e.g. `1990/01/01`, `2026-02-30`)
- **THEN** deciding throws a `RangeError` instead of returning an outcome

#### Scenario: Multiple knockouts are all listed
- **WHEN** a 20-year-old applicant with a sanctions match is decided
- **THEN** the outcome is `DECLINE` with reasons `KO_AGE` and `KO_SANCTIONS`

#### Scenario: F6 Ramon Cruz sanctions hit auto-declines
- **WHEN** Ramon Cruz (sanctions match, ₱50,000.00) is decided
- **THEN** the outcome is `DECLINE` with reason `KO_SANCTIONS` only

#### Scenario: Age boundaries pass
- **WHEN** applicants aged exactly 21 and exactly 65 are decided
- **THEN** neither fails `KO_AGE`, and an applicant aged 66 does

### Requirement: Referral triggers
The system SHALL compute DTI as (existing monthly obligations + new installment at the grade-C rate) ÷ verified monthly income, in whole basis points rounded down. It SHALL fire and list every applicable trigger, comparing strictly: `REF_DTI` (DTI above 40%); `REF_INCOME_MISMATCH` (declared vs verified differ by over 15% of declared); `REF_THIN_FILE` (bureau file THIN or NONE); `REF_ABOVE_AUTO_LIMIT` (amount above the product limit); `REF_GREY_ZONE` (score 600–699).

#### Scenario: Above auto-approval limit
- **GIVEN** a grade-B applicant scoring 705 with no other trigger
- **WHEN** a ₱400,000.00 application against product PL (auto-approval limit ₱300,000.00) is decided
- **THEN** the outcome is `REFER` with trigger `REF_ABOVE_AUTO_LIMIT`

#### Scenario: Strict thresholds
- **WHEN** DTI is exactly 40.00% or declared and verified income differ by exactly 15%
- **THEN** `REF_DTI` and `REF_INCOME_MISMATCH` respectively do not fire

#### Scenario: Non-positive verified income
- **WHEN** verified monthly income is zero or less
- **THEN** DTI is null and `REF_DTI` fires (DTI factor −35)

#### Scenario: Non-positive declared income
- **WHEN** declared monthly income is zero or less
- **THEN** `REF_INCOME_MISMATCH` fires

#### Scenario: Amount at the auto-approval limit
- **WHEN** an otherwise approvable ₱300,000.00 application is decided
- **THEN** `REF_ABOVE_AUTO_LIMIT` does not fire

#### Scenario: F3 Liza Navarro income mismatch refers
- **GIVEN** declared income ₱70,000 and verified income ₱55,000, ₱300,000.00 (at the auto-approval limit), otherwise clean
- **WHEN** the case is decided
- **THEN** the outcome is `REFER` with trigger `REF_INCOME_MISMATCH` only

#### Scenario: DTI above cap
- **GIVEN** an applicant scoring 668 whose DTI is 42%
- **WHEN** the case is decided
- **THEN** the outcome is `REFER` with triggers `REF_DTI` and `REF_GREY_ZONE`

#### Scenario: DTI alone causes referral
- **GIVEN** 8 years as customer, FULL file, stable inflow, no missed payment, DTI 42%, amount within auto-approval limit
- **WHEN** the case is decided
- **THEN** the score is 723, grade B, and the outcome is `REFER` with trigger `REF_DTI` only

#### Scenario: DTI exactly at cap
- **WHEN** an otherwise approvable applicant has DTI of exactly 4000 basis points
- **THEN** `REF_DTI` does not fire

### Requirement: Bureau outage routes to manual review
When the bureau result is unavailable (outage or timeout), the system SHALL still evaluate knockouts; if none fail it SHALL return `REFER` with reason `BUREAU_UNAVAILABLE` ("Credit bureau unavailable: routed to manual review") and SHALL NOT decline on score. No score is produced. Other referral triggers that also fire are listed alongside `BUREAU_UNAVAILABLE`.

#### Scenario: Outage on a clean applicant
- **GIVEN** Maria Santos's data and a bureau outage
- **WHEN** the case is decided
- **THEN** the outcome is `REFER` with reason `BUREAU_UNAVAILABLE` (plus any other fired trigger), not `DECLINE`

#### Scenario: Outage does not mask a knockout
- **GIVEN** a sanctions-match applicant and a bureau outage
- **WHEN** the case is decided
- **THEN** the outcome is `DECLINE` with `KO_SANCTIONS`

### Requirement: PL-Score 3.2 scorecard
The system SHALL score as: base 560; +11 × min(years as customer, 8); bureau file FULL +45, THIN +5, NONE −10; DTI <25% +45, <35% +25, <45% 0, otherwise −35; stable inflow +30; recent missed payment −40; clamped to 450–820. Grade SHALL be A ≥740, B ≥700, C ≥600, D ≥560, else E. Probability of default SHALL be max(0.6, round((900 − score) / 9) / 10) percent. The result SHALL include each factor's points.

#### Scenario: F1 Maria Santos approves
- **GIVEN** 6 years as customer, FULL bureau file, DTI below 25%, stable inflow, no missed payment, no knockouts, ₱150,000.00 for 24 months
- **WHEN** the case is decided
- **THEN** the score is 746, grade A, and the outcome is `APPROVE` with no triggers

#### Scenario: F2 Joel Reyes refers on thin file
- **GIVEN** 2 years as customer, THIN bureau file, DTI between 25% and 35%, no stable inflow, no missed payment, ₱200,000.00
- **WHEN** the case is decided
- **THEN** the score is 612, grade C, and the outcome is `REFER` with triggers `REF_THIN_FILE` and `REF_GREY_ZONE`

#### Scenario: Grey-zone applicant refers
- **GIVEN** 4 years, FULL file, DTI below 25%, stable inflow, a recent missed payment
- **WHEN** the case is decided
- **THEN** the score is 684, grade C, outcome `REFER` with trigger `REF_GREY_ZONE` only

#### Scenario: Score clamp
- **WHEN** a scorecard configuration would produce a raw score below 450 or above 820
- **THEN** the score is 450 or 820 respectively

### Requirement: Reason codes
Every `DECLINE` and `REFER` SHALL carry at least one reason code. Each code SHALL have a staff description and a borrower-safe description that reveals no score, rule threshold or watchlist detail.

#### Scenario: Sanctions decline is borrower-safe
- **WHEN** a case declines with `KO_SANCTIONS`
- **THEN** its borrower text does not mention sanctions or watchlists

### Requirement: Reproducible decision record payload
The decision result SHALL include the outcome, the complete input snapshot (application, applicant, bureau result, product config, decision date), every rule result, the score breakdown, grade, probability of default, reasons, and the versions `ruleSet "v4"`, `scorecard "PL-Score 3.2"` and the product config version. Deciding the same snapshot again SHALL produce an identical result. The decision SHALL NOT depend on the system clock or randomness.

#### Scenario: Replay from snapshot
- **GIVEN** a decision result for F2
- **WHEN** its stored input snapshot is decided again
- **THEN** the new result is deep-equal to the original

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

## ADDED Requirements

### Requirement: Decision uses the pinned product configuration
The automated decision SHALL use the product version the application is pinned to: its auto-approval limit, its decision bands, and the rule set it references (thresholds and referral toggles). A switched-off referral rule SHALL be recorded as passed with threshold "disabled" and SHALL NOT trigger a referral. Knockouts always run first. The decision record SHALL store that rule-set version and product version, and re-running the engine on a stored snapshot with the recorded versions SHALL give the same result. Seeded demo cases SHALL decide exactly as before this change.

#### Scenario: Existing demo outcomes unchanged
- **GIVEN** PL `v6` with rule set `v4` and bands 600/700
- **WHEN** the F1, F2 and F6 seeded cases are decided
- **THEN** outcomes, scores, grades, rule results and reasons equal those before this change, with rule set `v4` and product config `v6`

#### Scenario: In-flight application keeps its version
- **GIVEN** an application was created on PL `v6`, and then PL `v7` with auto-approval limit 10000000 is published
- **WHEN** that application is decided
- **THEN** the decision uses `v6` (auto-approval limit 30000000) and records product config `v6`

#### Scenario: Disabled referral rule
- **GIVEN** a product version using a rule set with the `thin` rule switched off
- **WHEN** an applicant with a thin bureau file and a passing score applies within the auto-approval limit
- **THEN** the thin-file rule is recorded as passed with threshold "disabled" and the outcome is not referred for thin file

# automated-decisioning Specification

## Purpose

Give every submitted personal loan application an automated outcome, store a reproducible, unchangeable decision record, and move the case to the matching status.

## Requirements

### Requirement: Decision runs on submission
After an application is saved as `SUBMITTED`, the system SHALL run the automated decision in the same request and return the application with the decided status (`APPROVED`, `REFERRED` or `DECLINED`) and its decision record.

#### Scenario: F1 auto-approve
- **WHEN** Paolo Tan submits Maria Santos for ₱150,000.00 over 24 months with the bureau in `NORMAL` mode
- **THEN** the response is 201 with status `APPROVED`, outcome `APPROVE`, score 746, grade `A`, no reasons

#### Scenario: F2 thin file refers
- **WHEN** Paolo submits Joel Reyes for ₱200,000.00 over 36 months
- **THEN** status is `REFERRED`, score 612, grade `C`, reasons are exactly `REF_THIN_FILE` and `REF_GREY_ZONE`

#### Scenario: Sanctions knockout declines
- **WHEN** Paolo submits Carlos Mendoza for ₱50,000.00 over 12 months
- **THEN** status is `DECLINED`, reasons are `KO_SANCTIONS`, score is null

#### Scenario: Above auto-approve limit refers
- **WHEN** Paolo submits Liza Fernandez for ₱400,000.00 over 36 months
- **THEN** status is `REFERRED`, score 705, grade `B`, reasons are exactly `REF_ABOVE_AUTO_LIMIT`

#### Scenario: Decision fails after the application is saved
- **GIVEN** the decision step is made to fail (test replaces the decision dependency)
- **WHEN** Paolo submits Maria Santos for ₱150,000.00 over 24 months
- **THEN** the response is 201 with status `SUBMITTED`, no decision record, and no decision history row

### Requirement: Bureau outage never declines
If the bureau is unavailable (outage or timeout), a case with no knockout SHALL be referred with reason `BUREAU_UNAVAILABLE` and no score. A knockout SHALL still decline.

#### Scenario: Outage refers
- **WHEN** the bureau mode is `OUTAGE` and Paolo submits Maria Santos for ₱150,000.00 over 24 months
- **THEN** status is `REFERRED`, reasons include `BUREAU_UNAVAILABLE`, score is null

#### Scenario: Timeout refers
- **WHEN** the bureau mode is `TIMEOUT` and Paolo submits Maria Santos for ₱150,000.00 over 24 months
- **THEN** status is `REFERRED` with `BUREAU_UNAVAILABLE`, and the response arrives within the bureau timeout plus 500 ms

#### Scenario: Knockout during outage still declines
- **WHEN** the bureau mode is `OUTAGE` and Paolo submits Carlos Mendoza for ₱50,000.00 over 12 months
- **THEN** status is `DECLINED` with `KO_SANCTIONS`

### Requirement: Decision record is complete
Each decision SHALL be stored as a record with id `DR-<application reference>-01` holding outcome, score, grade, probability of default in integer basis points, rule-set, scorecard and product-config versions, every rule result, reasons, triggers, DTI and the full input snapshot. Amounts SHALL be integer centavos.

#### Scenario: Record shown with the case
- **WHEN** any signed-in staff member opens `GET /applications/:id` for the F1 case
- **THEN** the body includes the decision record with id `DR-<its reference>-01`, rule set `v4`, scorecard `PL-Score 3.2`, product config `v6`, an integer `probabilityOfDefaultBp`, the rule results and the input snapshot

#### Scenario: Reproducible
- **WHEN** the engine is re-run on a stored record's input snapshot with the recorded versions
- **THEN** it returns the same outcome, score, grade, rule results and reasons

### Requirement: Decision record is append-only
Decision records SHALL never be changed or deleted, by the API or directly in the database. An application SHALL have at most one decision record.

#### Scenario: No mutation endpoints
- **WHEN** a client sends PUT, PATCH or DELETE to `/applications/:id/decision`
- **THEN** the response is 404 or 405 and the record is unchanged

#### Scenario: Database rejects edits
- **WHEN** an UPDATE or DELETE is run on the decision record table
- **THEN** the database raises an append-only error

### Requirement: Safe decision retry
`POST /applications/:id/decision` SHALL run the decision for a case still in `SUBMITTED`. If a decision record already exists it SHALL return that record with 200 and create nothing. Only loan officers MAY call it.

#### Scenario: Retry after failed first attempt
- **WHEN** a case is `SUBMITTED` with no record and Paolo calls the retry endpoint
- **THEN** the response is 201, a record is created and the status moves to the outcome

#### Scenario: Repeat returns the original
- **WHEN** Paolo calls the retry endpoint on an already decided case, twice at the same time
- **THEN** both responses carry the original record and the record count is still 1

#### Scenario: Any non-officer role is refused
- **WHEN** Rina Aquino (approver), Marco Bautista (loan ops) or Ella Reyes (supervisor) calls the retry endpoint
- **THEN** each gets 403 problem-details

### Requirement: Decision is recorded in case history
The change from `SUBMITTED` to the decided status SHALL write one activity-history row with action `Automated decision: <outcome>` and actor "Decision engine", in the same transaction as the status change and the decision record.

#### Scenario: History after submit
- **WHEN** Paolo submits Joel Reyes for ₱200,000.00 over 36 months
- **THEN** the history is "Application submitted" (Paolo Tan) then "Automated decision: REFER" (Decision engine), from `SUBMITTED` to `REFERRED`

#### Scenario: All or nothing
- **WHEN** inserting the decision record fails inside the decision transaction
- **THEN** the status stays `SUBMITTED` and no decision history row is written

### Requirement: Seeded demo cases
The seed SHALL create these decided applications, submitted by Paolo Tan, only when no applications exist: Maria Santos ₱150,000/24 → APPROVE 746 A; Joel Reyes ₱200,000/36 → REFER 612 C `REF_THIN_FILE`, `REF_GREY_ZONE`; Carlos Mendoza ₱50,000/12 → DECLINE `KO_SANCTIONS`; Ana Villanueva ₱180,000/24 → REFER 668 C `REF_DTI`, `REF_GREY_ZONE`; Ramon Cruz ₱120,000/24 → REFER 684 C `REF_GREY_ZONE`; Liza Fernandez ₱400,000/36 → REFER 705 B `REF_ABOVE_AUTO_LIMIT`.

#### Scenario: Seeded outcomes
- **WHEN** the seed runs on an empty case table
- **THEN** the six applications exist with exactly the outcomes, scores, grades and reason codes listed

#### Scenario: Idempotent seed
- **WHEN** the seed runs a second time
- **THEN** there are still six applications and six decision records

### Requirement: Decision panel in the case view
The backoffice case page SHALL show the decision record: outcome, score, grade, probability of default as a percent, every rule result (passed or failed, value, threshold), each reason's staff text, triggers and versions. A case with no record SHALL show "No decision yet".

#### Scenario: F2 case page
- **WHEN** a signed-in staff member opens the seeded Joel Reyes case
- **THEN** the page shows REFER, 612, grade C, the thin-file reason staff text, the rule results and versions `v4` / `PL-Score 3.2` / `v6`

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

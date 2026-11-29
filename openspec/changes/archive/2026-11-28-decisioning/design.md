# Design

## Context
`foundation` gives applications, case history and the `transition()` helper. `decision-engine` gives a pure `decide(input)` returning a `DecisionResult` with the input snapshot and versions. This change is the glue plus the first simulated external service.

## Decisions

### D1. Decide inside the create request, in a second transaction (failure is forced in tests by overriding the `CreditBureau`/decision provider token)
`ApplicationService.create` commits the `SUBMITTED` row and its history first (unchanged foundation behavior), then calls `DecisioningService.decide(applicationId)`. The decision runs in its own transaction: insert decision record, `transition()` to the outcome status, history row. If the decision fails, the application stays `SUBMITTED` (still valid and visible) and the create still returns 201 with status `SUBMITTED`; the officer uses the retry endpoint. Rationale: a crash in the decision never loses the application, and gives a real "safe retry" story.

### D2. Bureau call happens before the transaction
The bureau is called first, outside any DB transaction, so a 2-second timeout never holds a DB connection or lock. Its result becomes `BureauResult` (`OK` + file type, or `UNAVAILABLE`) and goes into the input snapshot.

### D3. One record per application, enforced by the database
`decision_record.application_id` is `UNIQUE`. Retry takes `SELECT … FOR UPDATE` on the application row, then returns the existing record if any. Two concurrent retries: one inserts, the other waits on the lock, then finds the record. Unique constraint is the backstop.

### D4. Append-only via trigger
Same pattern as `activity_history`: a `BEFORE UPDATE OR DELETE` trigger raising `decision_record is append-only`. The migration that truncates for tests uses `TRUNCATE`, which the trigger does not block (same as foundation).

### D5. Storage shape
Columns: `id` (text, `DR-APP-00001-01`), `application_id` (uuid unique FK), `outcome`, `score` (int null), `grade` (null), `probability_of_default_bp` (int null; PD % × 100, so no floats in the DB), `rule_set_version`, `scorecard_version`, `product_config_version`, `rule_results` jsonb, `reasons` jsonb, `triggers` jsonb, `dti_basis_points` (int null), `input_snapshot` jsonb, `created_at`. Centavo amounts in jsonb are JSON integers (all within safe-integer range; asserted on write).

### D6. System actor
Seed a staff row "Decision engine", id `00000000-0000-4000-8000-000000000000`, role `SYSTEM`. `Role.SYSTEM` is added to the enum but excluded from demo login (login checks a `loginable` flag / role ≠ SYSTEM) and from every `@Roles()` list. Keeps the history FK intact without a nullable actor.

### D6b. Bureau switch is open to all signed-in staff
Deliberate demo choice so the outage can be shown live from any role. Recorded in CONTEXT Assumptions and the design notes' security boundaries; a real system would restrict it to an admin role or remove it.

### D7. Port and simulator
`packages/contracts`: `interface CreditBureau { getFile(applicantId: string): Promise<{ fileType: 'FULL'|'THIN'|'NONE' }> }`, `class BureauUnavailableError`. `packages/base/decisioning/bureau.simulator.ts` implements it from the `applicant.bureau_file` column. Mode is in memory, initialised from `BUREAU_MODE`; `TIMEOUT` sleeps longer than `BUREAU_TIMEOUT_MS` (default 2000) and the caller wraps the call in a timeout race. Provided under a Nest token so tests can swap it.

### D8. Status enum
`ApplicationStatus` gains `APPROVED`, `REFERRED`, `DECLINED`. Postgres column is varchar with a CHECK constraint, updated by the migration.

### D9. Seeded demo cases
The foundation seed's applicant facts do not reproduce the documented scores (e.g. seeded Joel gives 601, not 612). The seed upsert is updated so each demo applicant has the same facts as its `decision-engine` fixture (F1_MARIA, F2_JOEL, HIGH_DTI → Ana, GREY_ZONE → Ramon, ABOVE_LIMIT → Liza, sanctions → Carlos). One source of truth for demo numbers; engine unit tests and e2e agree.

`seed()` creates the six demo applications only if none exist (idempotent), submitted by Paolo and decided via `DecisioningService` with the bureau in `NORMAL`, so the console opens with F1 and F2 ready. The e2e tests reset cases and do not depend on them.

## Risks
- `service-control` change folder exists but is empty; if it later adds a generic simulator admin, it should reuse this endpoint, not duplicate it.
- Score 746 vs PRD 742 already accepted in CONTEXT.
- The `loan-application` and `staff-access` MODIFIED deltas need `foundation` archived first (its specs become main specs); archive order: foundation → decision-engine → decisioning.

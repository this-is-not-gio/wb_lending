# Proposal

## Why

The pure decision engine (`decision-engine` change) is built and tested, but nothing calls it yet: a submitted application stays `SUBMITTED` forever. This change connects the engine to the application flow, so every submitted personal loan gets an automated outcome, a stored decision record, and the matching case status. It also adds the first simulated external service (credit bureau) with an outage switch, which gives us the required failure case: bureau outage routes to manual review, never to a decline. This is the step that makes F1 (auto-approve) and F2 (refer) visible end to end. Source: `docs/CONTEXT.md` → Automated decision, Failure + tests; ADR-0001 R4, R6, R7, R8.

## What Changes

- **Automated decision on submit.** After an application is saved as `SUBMITTED`, the API fetches the bureau file, runs the engine and moves the case to `APPROVED`, `REFERRED` or `DECLINED`. The create response includes the decision.
- **Decision record** (ADR-0001 R4). One append-only record per application, id `DR-<reference>-01` (e.g. `DR-APP-00001-01`): outcome, score, grade, probability of default, rule-set / scorecard / product-config versions, every rule result, reason codes with staff and borrower text, referral triggers, and the full input snapshot. The database rejects updates and deletes. Re-running the engine on the stored snapshot gives the same result.
- **Safe retry.** `POST /applications/:id/decision` runs the decision for a case still in `SUBMITTED` (e.g. the first attempt crashed). If a record already exists it returns that record unchanged; it never creates a second one.
- **Simulated credit bureau** (ADR-0001 R6). A `CreditBureau` port in `packages/contracts` and a simulator that reads the seeded applicant's bureau file type. Failure switch with modes `NORMAL`, `OUTAGE`, `TIMEOUT`; outage and timeout both become "bureau unavailable" for the engine. Never calls a real provider.
- **Bureau switch endpoint.** `GET/PUT /simulators/credit-bureau` to read and set the mode for demos and tests. Any signed-in staff member may use it (demo tool, documented).
- **Activity history** (R7). The status change is recorded as `Automated decision: <outcome>` by a seeded non-login actor "Decision engine".
- **Case view.** The backoffice case page shows the decision panel: outcome, score/grade/PD, rule results, reasons, triggers, versions. Status list and filters gain the three new statuses.
- **Seeded demo cases.** The seed adds the six demo applications from `docs/CONTEXT.md`, decided through the same code path. Seeded applicant facts are aligned with the engine test fixtures so the seeded scores match the documented demo scores (746, 612, 668, 684, 705).

Out of scope: officer recommendation, approver action and authority checks (`review-approval`); booking (`booking`); a general admin page for all simulator switches (`service-control`, if kept, may absorb the bureau switch later).

## Capabilities

### New Capabilities
- `automated-decisioning`: running the decision for a submitted application, storing the decision record, status transition, safe retry.
- `credit-bureau-simulator`: the simulated bureau, its failure modes and the switch endpoint.

### Modified Capabilities
- `loan-application`: the create response shows the decided status (stored first as `SUBMITTED`); list filter and case view cover the new statuses and the decision record.
- `staff-access`: the non-human "Decision engine" actor cannot sign in and is not listed.

## Impact

- `packages/contracts`: `CreditBureau` port + `BureauUnavailableError`.
- `packages/base`: `decisioning/` module (service, controller, decision-record entity, bureau simulator), migration (decision_record table + append-only trigger, new statuses, system actor), seed additions.
- `apps/api`: e2e tests for every Scenario.
- `apps/backoffice`: decision panel, statuses.
- Depends on `feat/decision-engine` being merged (engine, reason codes, `RULE_SET_V4`, `PL_SCORE_3_2`).

# Tasks

## 1. Contracts

- [x] 1.1 Types in `packages/base/src/decisioning/engine/types.ts`: `DecisionInput`, `BureauResult`, `RuleResult`, `ScoreBreakdown`, `DecisionResult`, `Grade`, `Outcome` — verify: `tsc` compiles.
- [x] 1.2 Versioned constants `RULE_SET_V4`, `PL_SCORE_3_2`, `PL_BANDS` and reason-code catalogue — verify: compiles; catalogue test (borrower-safe text) passes.
- [x] 1.3 Test fixtures for the six seeded cases (design table) — verify: used by 2.x tests.

## 2. Credit decision (`packages/base/src/decisioning/engine/`)

- [x] 2.1 Knockouts (age on decisionDate, sanctions, default) — tests: "Under-age applicant", "Multiple knockouts are all listed", "F6 Ramon Cruz sanctions hit auto-declines", "Age boundaries pass", "Knockout beats a high score".
- [x] 2.2 DTI (basis points, grade-C proxy installment) and referral triggers — tests: "Above auto-approval limit", "Amount at the auto-approval limit", "DTI above cap", "DTI alone causes referral", "DTI exactly at cap", "F3 Liza Navarro income mismatch refers".
- [x] 2.3 Scorecard, grade, PD, clamp — tests: "F1 Maria Santos approves", "F2 Joel Reyes refers on thin file", "Grey-zone applicant refers", "Score clamp".
- [x] 2.4 `decide()` orchestration and order — tests: "Score below decline band", all six fixtures produce expected outcome.
- [x] 2.5 Bureau outage path — tests: "Outage on a clean applicant", "Outage does not mask a knockout".
- [x] 2.6 Reason codes on every decline/refer — tests: "Sanctions decline is borrower-safe", property: every non-approve result has ≥1 reason.
- [x] 2.7 Reproducibility — test: "Replay from snapshot" (deep-equal; no `Date.now`/`Math.random` in engine, enforced by a grep test).

## 3. Loan pricing (`packages/base/src/booking/schedule/`)

- [x] 3.1 `price(principal, tenor, grade)` using core money helpers — tests: "F1 pricing", "Fractional money rejected".
- [x] 3.2 `buildSchedule(...)` floor-split + remainder on last — tests: "F2 counter-offer schedule", "Totals always reconcile" (exhaustive over tenor 6–36 × grades × sample principals incl. ₱20,000.01 and ₱499,999.99).

## 4. Approval authority (`packages/base/src/review/authority/`)

- [x] 4.1 `canApprove(staff, amount, grade)` — tests: "F2 within authority", "At the limit", "Above limit", "F5 home loan above authority", "Grade not allowed", "Officer cannot approve".
- [x] 4.2 `assertMakerChecker(maker, checker)` — tests: "Booking checked by its maker", "Different checker".

## 5. Docs

- [x] 5.1 `docs/CONTEXT.md`: Assumptions (F1 = 746 accepted by user 2026-11-28, DTI grade-C proxy, floor-split rounding); fix line listing "DTI cap" as a knockout → referral trigger.
- [x] 5.2 `docs/AI_LOG.md`: PRD score 742 unreachable — how it was found (enumeration) and the correction.
- [x] 5.3 `pnpm --filter @wb-lending/base test` green — verify: output.

## Workflow follow-up

- Run proposal-verifier, then `/openspec-apply-change decision-engine` in a worktree branched after foundation task 1.2/2.2 (or with temporary jest config), `/spec-review`, `/code-review`, archive, PR.

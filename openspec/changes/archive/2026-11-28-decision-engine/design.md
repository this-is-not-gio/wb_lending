# Design

## Context

`foundation` (in flight) sets up `packages/core` money helpers, `packages/base` entities and empty `decisioning`, `review` and `booking` module folders. This change adds only pure functions inside those folders. That keeps it parallel-safe: it touches no shared wiring, no `app.module.ts`, no migrations and no seed files.

## Goals / Non-Goals

**Goals:** deterministic and fully unit-tested rules that the later wiring changes call without changing them.
**Non-Goals:** persistence, HTTP, simulated-service ports, configuration editing UI.

## Decisions

1. **Pure functions, explicit inputs.** The main call is `decide(snapshot: DecisionInput): DecisionResult`. The snapshot carries `decisionDate`, so nothing reads the clock. The rule set, scorecard and bands are versioned constant objects (`RULE_SET_V4`, `PL_SCORE_3_2`) passed in, so a future version is a new object rather than an edit. Reproducibility then means a deep-equal replay.
2. **Bureau as a value, not a call.** The input has `bureau: { status: 'OK', fileType, ... } | { status: 'UNAVAILABLE' }`. The later decisioning change calls the simulated bureau port and converts an outage or timeout into `UNAVAILABLE`. The engine only interprets the value.
3. **Rule results as data.** Each rule returns `{ id, type: 'KNOCKOUT'|'REFERRAL', passed, value, threshold }`, which goes straight into the decision record and the case view.
4. **Reason-code catalogue.** One map of `code → { staff, borrower }` lives in `engine/reason-codes.ts`. A test asserts that no borrower text contains a score, a threshold or the word "sanction".
5. **DTI in basis points.** The installment used for DTI comes from loan-pricing at the scored grade. To avoid a circular dependency, DTI is computed with the **grade-C rate** (a conservative proxy) before scoring. DTI is an integer in basis points (`Math.floor(num * 10000 / den)`), so comparisons are exact. *Assumption, recorded in CONTEXT.md.*
6. **Rounding (ADR R1/R2).** Total interest and fee use `decimal.js` ROUND_HALF_UP to whole centavos, through the `packages/core` `multiplyRate` helper from foundation task 2.2 (rate passed as `bps×tenor/10000`). Each installment's principal and interest parts are floored, and the remainder goes on the last installment. Flooring guarantees every split is ≤ the even share, so the last installment is never smaller than the others and nothing is negative.
7. **Authority from staff data.** `canApprove(staff, amountCentavos, grade)` reads `role`, `approvalLimitCentavos` and `allowedGrades`, which are already on the foundation `Staff` entity. The function takes a plain object, not an entity. `assertMakerChecker(makerId, checkerId)` covers booking, disbursement and override checks.
8. **F1 score correction.** The PL-Score 3.2 table cannot produce 742 (enumerated over all factor combinations). F1's seed inputs are 6 years, FULL file, DTI <25%, stable inflow and no missed payment, giving **746 / A**. The other reference scores are reachable: 612, 668, 684 and 705.

## Seed input contract (for foundation task 3.3)

| Case | Age | Years | Bureau | DTI band | Inflow | Missed | Other | Amount / tenor | Expected |
|---|---|---|---|---|---|---|---|---|---|
| F1 Maria Santos | 34 | 6 | FULL | <25% | yes | no | — | ₱150,000 / 24 | 746 A APPROVE |
| F2 Joel Reyes | 29 | 2 | THIN | 25–35% | no | no | — | ₱200,000 / 36 | 612 C REFER |
| Sanctions | 41 | 5 | FULL | <25% | yes | no | sanctions | ₱100,000 / 12 | DECLINE KO_SANCTIONS |
| High DTI | 38 | 3 | FULL | 40–45% | yes | no | — | ₱180,000 / 24 | 668 C REFER |
| Grey zone | 45 | 4 | FULL | <25% | yes | yes | — | ₱120,000 / 24 | 684 C REFER |
| Above limit | 50 | 5 | FULL | <25% | no | no | — | ₱400,000 / 36 | 705 B REFER |

If foundation's seeded incomes and obligations differ, the tests use their own fixtures that match this table. The wiring change then reconciles the two.

## Risks / Trade-offs

- [Foundation not merged yet, so no Jest config for `packages/base`] → write code and tests now and run them once task 1.2 lands. If it's late, add a temporary local `jest.config.ts` in the worktree and drop it on rebase.
- [Grade-C proxy rate for DTI differs slightly from the final priced installment] → documented. The decision uses one consistent definition, which is stored in the snapshot.
- [Flat add-on understates the effective interest rate] → disclosure (CMP-002) shows the EIR in a later change. Noted in Limitations.

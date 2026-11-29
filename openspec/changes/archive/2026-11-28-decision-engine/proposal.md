# Proposal

## Why

The automated decision, the loan's price and repayment schedule, and the approver's authority check are the core rules of the MVP and most of the "engineering correctness" score. Writing them as pure, deterministic functions with no database or HTTP lets us build and test them now, in parallel with `foundation`. The later `decisioning`, `review-approval` and `booking` changes then only wire them to endpoints and storage. Source of truth: PRD v0.1 (claude.ai artifact TVUan7fBfNSkv6sy8UdX8q) §7.1, §04 and `docs/CONTEXT.md`.

## What Changes

- **Decision pipeline** (LND-DEC-002, LND-DEC-005, LND-DEC-006, LND-DEC-007; PRD §7.1). Steps run in a fixed order: policy knockouts, then the scorecard, then decision bands and referral triggers, giving an outcome of `APPROVE`, `REFER` or `DECLINE`.
  - Rule set **v4**. Knockouts: age 21–65, sanctions/watchlist match, existing default. Referral triggers: DTI above 40%, declared vs. verified income differing by more than 15%, thin or missing bureau file, amount above the product's auto-approval limit.
  - Knockouts always run first, and the score can never override them (PRD §7.1).
  - Bureau outage: a case with no knockout is referred with reason `BUREAU_UNAVAILABLE` and is never declined because of the outage.
- **Expert scorecard PL-Score 3.2** (LND-AIS-001, LND-AIS-003, LND-AIS-004 cold-start). A deterministic points table produces a score from 450 to 820, a grade from A to E, a probability of default, and the points each factor contributed.
- **Reason codes** (LND-DEC-007, LND-AIS-003). Every decline and referral carries standardised codes. Each code has a staff text and a borrower-safe text.
- **Decision-record payload** (ADR-0001 R4). It holds the outcome, the full input snapshot, each rule's result, the score breakdown, the reasons and triggers, and the versions used: `ruleSet: "v4"`, `scorecard: "PL-Score 3.2"`, `productConfig: "v6"`. Running the same input again gives the same payload.
- **Pricing and repayment schedule** (LND-PC-002, LND-CMP-002; ADR-0001 R1/R2). Interest is a flat monthly add-on rate set by grade. The processing fee is 2%. All amounts are integer centavos with a documented rounding rule, the rounding remainder goes on the last installment, and the schedule total equals principal plus interest.
- **Approval authority and maker-checker checks** (LND-WF-004, LND-WF-005, LND-CMP-011). The approver's amount limit and allowed grades are checked, and the preparer of an action can never also be its checker.
- Code locations, as pure modules: `packages/base/src/decisioning/engine/`, `packages/base/src/booking/schedule/`, `packages/base/src/review/authority/`.

PRD flow coverage: F1, F2, F3 and F6 decision outcomes, and the F5 authority block, each have a named scenario. F4 (OCR intake), F7 (collections) and F8 (config/model change) are out of MVP scope.

Out of scope: HTTP endpoints, persisting decision records, status transitions and activity history (handled by the later wiring changes); the simulated bureau/KYC adapter ports (`packages/contracts`); a no-code rules editor, rule versioning UI, champion/challenger and ML models (LND-DEC-001/003/004/009, LND-AIS-005+); credit committee workflow (WF-010); amortised interest.

## Capabilities

### New Capabilities
- `credit-decision`: knockout rules, scorecard, bands and triggers producing a reproducible decision with reason codes.
- `loan-pricing`: rate by grade, fee and an exact centavo repayment schedule.
- `approval-authority`: whether a given staff member may approve an amount/grade, and the maker ≠ checker rule.

### Modified Capabilities
_None._

## Impact

- New code in `packages/base` (pure TypeScript, no Nest/TypeORM imports) plus Jest unit tests.
- Depends on `foundation` task 1.2 (TS/Jest config for `packages/base`) and 2.2 (`packages/core` money helpers). The engine code can be written before those land; its tests run once they exist.
- Spec gap found: the PRD's F1 reference score of 742 cannot be produced by the PL-Score 3.2 table. This change specifies F1 as 746, which keeps grade A and the same outcome. It is recorded in `docs/AI_LOG.md` and `docs/CONTEXT.md`.

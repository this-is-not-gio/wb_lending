# Agent Guide — WhiteBank Lending MVP

Requirements and assumptions: `docs/CONTEXT.md`. Binding decisions: `docs/adr/`.

## Source of truth
- Specs (`openspec/specs/`) win over code. If they disagree, fix the code or propose a spec change.
- Any non-trivial change needs a change folder in `openspec/changes/` **before** code.

## Where to edit
| Concern | Location |
|---|---|
| HTTP API, composition | `apps/api` |
| Customer/staff web UI | `apps/web`, `apps/admin`, `apps/backoffice` |
| Shared decorators, DTOs, guards, utils | `packages/core` |
| Ports for simulated external services | `packages/contracts` |
| Feature modules + DB migrations | `packages/base` |
| Shared React components | `packages/ui` |
| Behavior specs | `openspec/specs/<capability>/spec.md` |
| Decisions | `docs/adr/NNNN-title.md` |

## Working process
1. Read the relevant specs. 2. `/openspec-propose`. 3. Run the `proposal-verifier` agent on the change.
4. `/openspec-apply-change`: implement per `tasks.md`, no drive-by refactors, every Scenario gets a test.
5. Docs change in the same PR. 6. `/spec-review`, manual test (walk every Scenario in the running app), `/code-review` (fresh session) — repeat each until clean.
7. `/openspec-archive-change`, then open a draft PR.

## Running tests
- While iterating: `pnpm test:changed` (only tests affected vs `main`; API and backoffice run in parallel) or one file, e.g. `pnpm --filter @wb-lending/api exec jest test/booking.spec.ts`.
- Full suite (`pnpm test:full`) once per branch, right before the PR. Don't re-run it after a rebase that only brought in docs/specs; `pnpm test:changed` is enough.
- There is no CI yet, so the PR description must state which run was done.

## Rebasing and merge train
Test in proportion to what the rebase brought in (`git diff --stat ORIG_HEAD HEAD`):
| Rebase brought in | Run |
|---|---|
| Only docs, specs, `openspec/` | Nothing |
| Code in other areas, no conflicts | `pnpm test:changed` |
| Conflicts resolved, or a migration/`packages/base` change | `pnpm test:changed` plus the branch's own specs; recreate the test DB only if migrations changed |
| Final state of `main` after the last merge | One `pnpm test:full` |
- Merge branches one at a time; each rebase is tested against the current `main`, never a full run per branch per rebase.
- Skip DB recreation and package rebuilds unless migrations or shared packages changed.
- If a full run is needed on a branch already fully tested, say so in the PR instead of repeating it.

## Non-negotiables
- Business rules, permissions, authority limits, maker-checker enforced in the **backend**; UI hiding is cosmetic.
- Money = integer centavos everywhere (DB, domain, API). Never floats. Rounding rule documented; remainder on last installment.
- Decision records are append-only with full input snapshot + rule-set/scorecard versions.
- Booking and disbursement require an idempotency key; repeat returns the original result.
- Each simulated external service sits behind its own interface with a failure-injection switch.
- Every state change writes an activity-history row (actor, action, from→to, timestamp).
- Synthetic data only; never call a real provider. Never log secrets, tokens or personal data.
- Log non-obvious decisions and AI corrections in `docs/AI_LOG.md`; record assumptions in `docs/CONTEXT.md`.

## Commits and PRs
- Commits: Conventional Commits (`feat(api): ...`). PR title: `[<ticket>] <summary>`. Defined separately on purpose.
- Agents never approve or merge. A human does.

## Required output of every change
Specs relied on · change folder · tasks completed · spec gaps found.

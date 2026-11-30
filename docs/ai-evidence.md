# AI-Assisted Development and Verification Evidence

**Tool disclosed:** Claude only (Claude Code CLI, Opus models), including its subagents (a read-only `proposal-verifier`) and project skills (`/openspec-*`, `/spec-review`, `/code-review`). No other AI tool was used. The full running log of AI output, verification and corrections is in `docs/AI_LOG.md`.

## Workflow

```mermaid
flowchart LR
  ME([Me: scope, rules, assumptions]) --> P[Planner session<br/>writes OpenSpec proposal,<br/>design, specs, tasks]
  CTX[(Context given to Claude:<br/>PRD excerpt, prototype, CLAUDE.md,<br/>ADR-0001 engineering rules,<br/>docs/CONTEXT.md)] --> P
  P --> V{proposal-verifier<br/>APPROVE / REJECT / ESCALATE}
  V -- reject --> P
  V -- escalate --> ME
  V -- approve --> B[Builder session<br/>own git worktree,<br/>code + tests together]
  B --> T[Automated tests<br/>unit + e2e on real Postgres 16]
  T --> R[Fresh Opus reviewer<br/>/spec-review + /code-review]
  R -- findings --> B
  R --> H([Me: inspect, run app,<br/>merge PR])
  H --> LOG[(docs/AI_LOG.md)]
```

Each feature ran as one OpenSpec change in its own worktree, so a plan, its build and its review never shared a context window. I wrote the non-negotiables (integer centavos, backend enforcement, append-only decisions, idempotency, simulator failure switches) into `CLAUDE.md` and `docs/adr/0001-engineering-rules.md` before any code, so every session started from them.

## Showcase 1: idempotent booking (correction)

- **Task and context:** build booking with `Idempotency-Key` from the `booking` OpenSpec change and ADR-0001 R5.
- **AI output:** Claude wrote the stale-key takeover in `packages/base/src/booking/idempotency.service.ts` as `const taken = await ds.query('UPDATE … RETURNING key')` and checked `taken.length === 0`.
- **Verification:** the e2e test *"Same key while in progress"* (`apps/api/test/booking.spec.ts:275`) failed. A repeated key ran the confirm a second time instead of answering 409, and the stale-takeover test saw no 409.
- **Correction:** TypeORM returns `[rows, affectedCount]` for `UPDATE … RETURNING`, so the length was always 2 and every in-progress key looked stale. That would have allowed a **double booking**. Fixed by destructuring the rows. Both tests now pin the behaviour.

## Showcase 2: scorecard numbers (rejection of a plausible output)

- **Task and context:** decision-engine proposal from PRD §7.1 and the prototype's PL-Score 3.2 table.
- **AI output:** Claude drafted test scenarios using the PRD's reference scores (F1 = 742, F2 = 612, …).
- **Verification:** I had every factor combination of the scorecard enumerated (9 × 3 × 4 × 2 × 2). No combination gives 742.
- **Correction:** the proposal-verifier escalated the conflict with the PRD to me. I decided F1 = 746 (same grade A, same outcome) and recorded the assumption. Later the verifier rejected a draft because the seeded Joel scored 601, not 612. Now the seed derives applicant facts from the engine's test fixtures, so the demo and the tests share one source of truth.

## Other checks worth noting

- Rejected a subagent's invented applicant fields and status list; aligned them to the real entity.
- Removed an unrelated npm package (`cn`) that the shadcn CLI pulled in.
- Fixed a test whose birth date gave age 64 for an "age 65" boundary; the engine was correct.

## What the AI did vs what I own

| AI assistance | My decisions and accountability |
|---|---|
| Drafted proposals, specs, code and tests | Scope and deferrals, all PRD-conflict resolutions (746, DTI definition, rounding rule) |
| Ran tests and reported failures | Engineering rules in ADR-0001 and CLAUDE.md |
| Independent review in a fresh session | Reviewing every PR diff, running the app, merging |
| Drafted these notes | Final content, which I can explain without the tool |

## Limitations of this evidence

The log records notable corrections, not every prompt; routine accepted output is not logged line by line. Reviews were done by Claude in separate sessions, so the review is independent of the builder's context but not of the model. Human verification is by tests and by running the app. There was no second human reviewer.

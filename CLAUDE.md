# WhiteBank Lending MVP

Read `docs/CONTEXT.md` first: it is the requirements checklist, deliverables, and assumptions for this challenge.

## Non-negotiables
- Every business rule, permission, authority limit and maker-checker check is enforced in the **backend**. UI hiding is cosmetic only.
- Money is **integer centavos** everywhere (DB, domain, API). Never floats.
- Decision records are append-only and store the full input snapshot + rule-set/scorecard versions.
- Booking and disbursement require an idempotency key; a repeat returns the original result.
- Each simulated external service (bureau, KYC/AML, core banking, e-sign, disbursement) lives behind its own interface with a failure-injection switch (outage/timeout).
- Every state change writes an activity-history row (actor, action, from→to, timestamp).
- Synthetic data only. Never call a real provider API.

## Working conventions
- Write tests alongside every rule/permission/booking change; tests must pass before merging a worktree branch.
- Log non-obvious decisions and AI corrections in `docs/AI_LOG.md` (evidence deliverable).
- Record assumptions in `docs/CONTEXT.md` → Assumptions.

## Agent workflow
Process, where-to-edit table and ADR rules: see `AGENTS.md` and `docs/adr/`.

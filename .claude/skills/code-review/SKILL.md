---
name: code-review
description: Project code review of the branch diff against AGENTS.md and docs/adr. Use for "review this branch" in this repo; run in a fresh session for independence.
---

Question answered: **is this good code for this repo?**

Review `git diff main...HEAD` for:
- Conventions and file placement (AGENTS.md "Where to edit").
- ADR compliance (`docs/adr/`, cite rule numbers like R1).
- Security: authorization in backend, input validation, no secrets/personal data in logs.
- Money handling: integer centavos, no floats, rounding per R2.
- Idempotency, maker-checker, activity-history rows on every state change.
- Error format (RFC 9457).
- Tests are real: assert behavior, would fail without the change.
- Non-negotiables in AGENTS.md.

Output findings ranked by severity. Each: file:line, the rule violated, a concrete fix. If none: `Clean.`

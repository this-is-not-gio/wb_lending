# AI Log

Non-obvious decisions and AI corrections (evidence deliverable).

| Date | Context | AI output | Verification | Correction/rejection |
|---|---|---|---|---|
| 2026-11-28 | foundation apply: proposal/design/specs + ADR-0001 | Claude wrote the API, packages, 44 e2e + 11 unit tests; a subagent built the backoffice from a written API contract | e2e against real Postgres 16 (embedded, Docker unavailable); live curl smoke test (create 201, out-of-limit 422 problem-details, no-cookie redirect) | Rejected subagent's guessed applicant fields (monthlyIncome, flags) and invented status list; aligned to real entity. Moved module shells from one shared file to per-folder files to avoid worktree conflicts. Added DB trigger so history is append-only beyond the API. |

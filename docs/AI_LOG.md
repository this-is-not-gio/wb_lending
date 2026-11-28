# AI Log

Non-obvious decisions and AI corrections (evidence deliverable).

| Date | Context | AI output | Verification | Correction/rejection |
|---|---|---|---|---|
| 2026-11-28 | decision-engine proposal: PRD v0.1 §7.1 + prototype scorecard PL-Score 3.2 | Claude drafted scenarios using the PRD's reference scores (F1 742, F2 612, 668, 684, 705) | Enumerated every factor combination of the scorecard (9 year values x 3 bureau x 4 DTI x 2 inflow x 2 missed) | 742 is unreachable; F1 set to 746 (still A / approve). proposal-verifier escalated the PRD conflict; the user accepted 746. Verifier also caught an under-specified DTI definition and missing multi-knockout scenarios; both added. |
| 2026-11-28 | decision-engine apply | Claude wrote an age-65 boundary test with a birth date that gives age 64 | The test failed against the engine; the engine was correct | Test fixed to the last day of age 65, plus an age-66 negative case. |
| 2026-11-28 | foundation apply: proposal/design/specs + ADR-0001 | Claude wrote the API, packages, 44 e2e + 11 unit tests; a subagent built the backoffice from a written API contract | e2e against real Postgres 16 (embedded, Docker unavailable); live curl smoke test (create 201, out-of-limit 422 problem-details, no-cookie redirect) | Rejected subagent's guessed applicant fields (monthlyIncome, flags) and invented status list; aligned to real entity. Moved module shells from one shared file to per-folder files to avoid worktree conflicts. Added DB trigger so history is append-only beyond the API. |

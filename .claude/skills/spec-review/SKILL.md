---
name: spec-review
description: Check that the current change matches its OpenSpec change folder. Use after /openspec-apply-change, before code review, or when asked "does this match the spec?".
---

Question answered: **does the diff match the spec?** Not "is it good code".

Input: change id (ask if missing). Read `openspec/changes/<id>/` and `git diff main...HEAD`.

Check:
1. Every task in `tasks.md` is done (or explicitly deferred with a reason).
2. Every Requirement and Scenario is implemented.
3. Every Scenario has a test that fails without the change.
4. The diff adds nothing unspecified (no extra endpoints, fields, behavior).
5. Docs are updated in the same diff.
6. `npx openspec validate <id>` passes.

Output: list of findings marked **blocking** / **non-blocking**, each with file:line and the Requirement it concerns. If none, output exactly `Clean.`

# Refinement report: `feat/e2e-refine`

Handoff to the orchestrator for committing and merging. Worktree: `wb_lending-e2e`. Base: `main` at `ecb9e20`. This branch is 2 commits behind `origin/main` and can fast-forward.

Scope: backoffice UI and light logic only. No API, migration, or state-machine change. Nothing is committed yet.

## Verification (run 2026-11-30)
- `pnpm tsc --noEmit` in `apps/backoffice`: clean.
- `pnpm vitest run` in `apps/backoffice`: 64 files, 528 tests, all passed.
- Not run: API tests (no API change), and a browser walkthrough of every change. Each change was previewed while it was built, but not re-walked after the last edit.
- Known flake: `form.test.tsx` can time out at 5 s under load. It passed in this full run and is unrelated to these changes.

## Blocker before committing: unresolved index state
The index holds leftovers from an earlier stash pop. They are not part of this work.

| Path | State | Resolution |
|---|---|---|
| `openspec/specs/backoffice-ui/spec.md` | UU (conflict markers) | Take `origin/main`'s copy. It already has the Credit committee nav text, the Landing page by role requirement, and the approver scenario. |
| `openspec/specs/staff-access/spec.md` | UU (conflict markers) | Take `origin/main`'s copy. It already has "Tenant administrator reaches only routes that name the role". |
| `openspec/changes/archive/2026-11-30-collection-contacts/.openspec.yaml` and `2026-11-30-integrations-console/**` (9 files) | UD | Main already archives these (14 files under both archive folders). Take main's copy. |

Suggested order: `git checkout origin/main -- openspec/`, then `git merge --ff-only origin/main`. Run `git status` to confirm that only the files below remain.

**Spec follow-up (not done here).** `backoffice-ui/spec.md` on main describes the sidebar as "New application and Email and file intake for loan officers and Credit committee for approvers". It does not mention the **Loan Application** group, the intake badge, or the Documents card states. Add these in a small spec-sync change, or record them as deltas.

## Changes by topic (suggested commits)

### 1. Navigation: Loan Application group and intake badge
- `lib/routes.ts`: adds `/intake` ("Email and file intake") and renames the group to **Loan Application**. `/committee` joins it. This feeds breadcrumbs, so intake now has one.
- `lib/nav.ts`: Work queues, New application, Email and file intake (officer), and Credit committee (approver) share the group.
- `components/app-sidebar.tsx`: new `badges` prop that renders a count badge, with `aria-label="N to resolve"`.
- `components/app-shell.tsx`: officers only. Passes the count of unresolved drafts as `badges={{ '/intake': n }}`.
- `lib/intake-badge.ts`: `unresolvedDrafts` counts drafts that have flags.
- Tests: `routes.test.ts`, `nav.test.ts`, `site-header.test.tsx`, `app-sidebar.test.tsx`, `intake-badge.test.ts`.

### 2. Intake drafts table
- `components/intake/draft-row.tsx` (new): a whole-row clickable row that opens `/cases/new?draft=<id>`, with `role="link"` and keyboard support.
- `components/intake/intake-drafts-table.tsx`: styled like the queue table.
- Drafts are kept out of Work queues. `app/cases/page.tsx` has the drafts section removed. `app/cases/drafts-list.tsx` and its test are deleted. `lib/queues.ts` and `queue-tabs.tsx` are unchanged from HEAD.

### 3. Destructive actions and friendly errors
- Destructive button style is used for Reject (`booking-actions.tsx`), Withdraw (`info-request-actions.tsx`), and a Decline recommendation (`officer-actions.tsx`).
- A recommendation with reason `RR_OTHER` and no note is blocked client-side with a clear message.
- `lib/review.ts` has a new `friendlyDetail()` that rewrites the API's "note is required when the reason is X" into the friendly message. It has 2 new tests.
- The backend still enforces the rule. The UI change is only wording.

### 4. Decision summary and Documents card
- The outcome callout (`OutcomeBanner`) moves from `cases/[id]/page.tsx` into `decision-summary-card.tsx`.
- `components/case/documents-card.tsx` is redesigned:
  - Three state icons, each with an `aria-label`: On file (check), Missing (X), Requested (circle).
  - View and Download for uploaded documents, via `/api/documents/:id`.
  - "Other documents (n)" group for files whose type is outside the suggested list.
  - View and Download on received requested documents.
  - Smaller badges.
- Tests: `documents-card.test.tsx` has 13 passing tests.

## Known limits and risks
- **Label matching.** Uploaded files are matched to requested documents by label. That is a workaround. A better fix is for the API to return a document id on each request item. This needs a backend change and has not been requested.
- **Admin pages.** They failed earlier because the worktree DB `wb_lending_e2e` was not migrated. `pnpm db:setup` fixed it. This is a local-environment issue, not a code change.
- **No AI_LOG entry yet.** `CLAUDE.md` asks for non-obvious decisions to be logged in `docs/AI_LOG.md`. Candidates: moving the intake out of Work queues into a badge, and the label-matching workaround.

## Open item: Offer stage (not started)
The user wants an application held at an Offer stage after approval until the borrower accepts or declines, with a simulated borrower action. This is **not built in this worktree**.

- `feat/borrower-offer` (worktree `wb_lending-offer`) already implements most of it. Statuses are `OFFER_ACCEPTED`, `OFFER_DECLINED` and `SIGNED`. Accept and decline are borrower-only, with a 409 on a wrong status and a 403 for staff. There is an e-sign simulator with failure switches, and booking is gated on `SIGNED`.
- Gaps on that branch: seed task 9.4 and walkthrough 11.4 are unchecked. The offer appears automatically at approval. There is no explicit "send offer" step for the approver or supervisor.
- It is 6 commits ahead of and 2 behind `main`, and its package layout needs checking before a merge.
- This touches the state machine and migrations, so it should go through the orchestrator: merge `feat/borrower-offer` first, then add the explicit "send offer" step as an OpenSpec change.

## Orchestrator checklist
1. Resolve the index (see the blocker) and fast-forward to `origin/main`.
2. Commit the four topics above separately.
3. Re-run `pnpm tsc --noEmit` and `pnpm vitest run` in `apps/backoffice`.
4. Open a PR into `main`.
5. Decide how the Offer stage comes in. The recommendation is to merge `feat/borrower-offer` first.

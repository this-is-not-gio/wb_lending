## 1. Contracts and data

- [x] 1.1 Add `INFO_REQUESTED` and `WITHDRAWN` to `ApplicationStatus`, `assignedOfficerId` to `Application`, and an `InformationRequest` entity; export from `packages/base/src/index.ts`. Verify: `pnpm -w typecheck` passes.
- [x] 1.2 Migration: status CHECK, `assigned_officer_id`, `information_request` table with one-OPEN-per-application partial unique index. Verify: migration test runs up and down on a clean DB.
- [x] 1.3 Update `application/sla.ts` (INFO_REQUESTED no SLA, owner Loan officers; WITHDRAWN closed) with unit tests for the three work-queues SLA scenarios.

## 2. Backend rules

- [x] 2.0 Make documents optional: drop the missing-document check in create and submit-draft, make `documentIds` optional in the DTO; keep unknown/used/other-user checks. Verify: update `application-documents`, `application-drafts`, `loan-application` api tests ("No documents", "Only some documents", "Submit without documents", "Documents are optional").

- [x] 2.1 Send request service + route (items optional, message optional, at least one of them, REFERRED only, loan officer only, 409 when one is open) using `transition()`. Verify: api tests for every "Send an information request" scenario.
- [x] 2.2 Complete service + route (INFO_REQUESTED only, no note, closes request, returns to REFERRED). Verify: tests for "Mark the borrower as complied" scenarios.
- [x] 2.3 Withdraw service + route (REFERRED/INFO_REQUESTED, optional note, closes open request, terminal). Verify: tests for "Withdraw the application" scenarios including post-withdraw 409s on recommend and request.
- [x] 2.4 Reassign service + route and officer listing if none exists (active LOAN_OFFICER, not current assignee, status unchanged, history row naming both). Verify: tests for "Reassign the case" scenarios.
- [x] 2.5 Extend `GET /applications/:id` with `openInformationRequest` and `assignedOfficer`; confirm history rows for all four actions. Verify: tests for "Activity for every change".
- [x] 2.6 Work queues: loan officer queue includes `INFO_REQUESTED`; `WITHDRAWN` excluded everywhere. Verify: test for "Officer sees waiting cases" and "Withdrawn is closed".

## 3. Backoffice UI

- [x] 3.1 Types, server actions and `next-action.ts` (`INFO_REQUESTED` → loan officer, `WITHDRAWN` closed), status labels and stage tracker handling. Verify: unit tests in `lib/*.test.ts`.
- [x] 3.0 New application form: label documents optional, remove the Submit-disabled-until-uploaded rule and required validation in `application-schema.ts`/`required-documents.tsx`. Verify: update `form.test.tsx` for "Submit enabled without documents".
- [ ] 3.2 Wire the Request information modal to the API; enable Send with at least one item or a message; no message-required or required-item UI. Verify: component test "Send without a message".
- [ ] 3.3 `CaseCard` footer slot; Next action card callout, "Borrower has complied" simulate button, and Withdraw (confirm, optional note) and Reassign (officer picker) in the footer for REFERRED/INFO_REQUESTED, officer only. Verify: page tests for the case-view scenarios, including "Other roles see no officer footer".

## 4. Seed and docs

- [ ] 4.1 Seed one `INFO_REQUESTED` and one `WITHDRAWN` case. Verify: `pnpm seed` runs and both show in the backoffice.
- [ ] 4.2 Record assumptions in `docs/CONTEXT.md` (withdraw = application, complied is staff-recorded, assignment informational) and a note in `docs/AI_LOG.md`. Verify: docs diff present in the same PR.

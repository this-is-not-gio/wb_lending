## Context

See proposal.md for motivation. Today `ApplicationStatus` has no info-requested or withdrawn state, `application` has no assignee, and `RequestInfoForm` in `officer-actions.tsx` is local state with a disabled button. All status changes go through `transition()` (transaction + history row). Statuses are guarded by DB CHECK constraints that earlier migrations rewrote, so new statuses need a migration. `slaFor()` in `application/sla.ts` maps status to target hours and owner role.

## Goals / Non-Goals

**Goals:** a working request → complied loop, withdraw and reassign, all enforced server-side with history.
**Non-Goals:** borrower portal, file attachment to existing applications, notifications, request expiry.

## Decisions

1. **New statuses `INFO_REQUESTED` and `WITHDRAWN`** rather than a flag on `REFERRED`. The stage tracker, queues, SLA and history already key off status; a flag would need parallel handling everywhere. Alternative (flag) rejected.
2. **`information_request` table**: id, application_id, items jsonb (`[{label}]`, no `required` field), message nullable, status (`OPEN|COMPLIED|WITHDRAWN`), requested_by, requested_at, closed_by, closed_at. At most one `OPEN` per application (partial unique index). Rows are never deleted; closing updates status/closed_*. This keeps "not required" literal: there is no required flag to validate and compliance never checks items.
3. **"Borrower has complied" is a simulation button** (there is no borrower channel), not a verified event: it closes the request and transitions `INFO_REQUESTED` → `REFERRED`. No note, no check that files arrived (files cannot be attached to an existing application in this change).
4. **Withdraw is terminal**, allowed from `REFERRED`/`INFO_REQUESTED` only, note optional. It also closes an open request in the same transaction.
5. **Documents become optional at submission.** The product's `required_documents` list stays (as suggestions, labelled optional); the create/submit-draft checks that compared uploads to that list are removed, while ownership/already-attached checks stay. `document_ids` becomes optional.
6. **Reassign adds nullable `application.assigned_officer_id`** (FK staff). It is informational (no ownership lock; any loan officer acting is fine) so existing maker-checker and authority rules are untouched. Target must be an active `LOAN_OFFICER` and differ from the current assignee. Writes a history row with `from = to = status` and the action text naming both people.
7. **Endpoints** (loan officer only via `@Roles`): `POST /applications/:id/information-requests`, `POST /applications/:id/information-requests/current/complete`, `POST /applications/:id/withdraw`, `POST /applications/:id/reassign`, plus `GET /staff?role=LOAN_OFFICER` for the picker if no staff listing exists. `GET /applications/:id` returns `openInformationRequest` and `assignedOfficer`.
8. **UI**: `NextActionCard` renders a callout (existing alert styling) and a "Borrower has complied" button when `INFO_REQUESTED`; a footer row (CaseCard gets an optional `footer` slot) holds Withdraw (confirm dialog, optional note) and Reassign (dialog with officer Select). `canAct`/`nextActorText` get `INFO_REQUESTED` → loan officer and `WITHDRAWN` → closed. The existing request modal is wired to the API and its "Send request" button is enabled when at least one item or a message exists.

## Risks / Trade-offs

- [Adding statuses breaks exhaustive status maps/labels] → grep every status map (sla, queues, stage tracker, labels) and add tests.
- [Officer marks complied with nothing received] → accepted per the requirement that requests are optional; history records who did it.
- [Concurrent complete/withdraw] → lock the application row inside the transaction like review does; second caller gets 409.
- [Assignment is not enforced] → documented as informational in CONTEXT assumptions.

## Migration Plan

One migration: rewrite the `application.status` CHECK to include the new statuses, add `assigned_officer_id`, create `information_request` with the partial unique index. Down reverses (fails if rows use the new statuses; acceptable for MVP). Update the seed with one `INFO_REQUESTED` and one `WITHDRAWN` case.

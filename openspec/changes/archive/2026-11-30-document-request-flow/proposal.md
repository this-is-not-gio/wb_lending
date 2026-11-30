## Why

"Request information" on a referred case is a mock: the modal says "Sending is not connected to the API yet, so nothing is sent", and the case never leaves `REFERRED`. The lifecycle in `docs/CONTEXT.md` already lists "Info requested" and "Withdrawn" as side exits, but neither exists. Officers need a working end-to-end loop: ask the borrower, see that the request is outstanding, clear it when the borrower complies, or withdraw/reassign the case.

## What Changes

- Sending a request becomes real: `POST /applications/:id/information-requests` creates an information request and moves the case `REFERRED` → `INFO_REQUESTED` (new status).
- **New application page:** document uploads become **optional**. Submit no longer waits for documents, and the API stops rejecting applications that lack them (`application-documents`, `application-drafts`, `loan-application`).
- Requested items in an information request are also optional, and **no comment/message is required** (a request needs at least one item or a message).
- Next action card while `INFO_REQUESTED`: a callout "Information request sent" (items, sent time), and below it a **"Borrower has complied"** button that simulates the borrower's response: it clears the request and returns the case to `REFERRED`. No note required.
- Next action card footer gets **Withdraw** (ends the application as new terminal status `WITHDRAWN`) and **Reassign** (assigns the case to another loan officer), shown for `REFERRED` and `INFO_REQUESTED`.
- New nullable `assignedOfficerId` on the application, set by Reassign.
- Work queues: `INFO_REQUESTED` has no SLA clock (waiting on the borrower) and stays in the loan officer queue; `WITHDRAWN` is closed.
- Every transition and reassignment writes an activity-history row.

Out of scope: a borrower-facing portal or notifications (compliance is recorded by staff); attaching new files to an existing application; auto-expiry of requests; reassigning outside `REFERRED`/`INFO_REQUESTED`; withdrawing after approval.

## Capabilities

### New Capabilities
- `information-request`: send, complete, withdraw and reassign around an information request on a referred case.

### Modified Capabilities
- `application-documents`, `application-drafts`, `loan-application`: documents optional on submission.
- `case-view`: Next action card gains the sent callout, the compliance trigger and the Withdraw/Reassign footer.
- `work-queues`: SLA policy and queue membership for `INFO_REQUESTED` and `WITHDRAWN`.

## Impact

- `packages/base`: `ApplicationStatus` (+`INFO_REQUESTED`, `WITHDRAWN`), new information-request entity/service/controller, `application.assigned_officer_id`, migration (status CHECK, new table), `application/sla.ts`, seed.
- `apps/api`: new routes and tests. `apps/backoffice`: new application form and `required-documents.tsx`, `officer-actions.tsx`, `next-action-card.tsx`, `lib/next-action.ts`, `app/actions.ts`, `lib/types.ts`, queue/status labels.
- Docs: `docs/CONTEXT.md` (assumptions), `docs/AI_LOG.md`. Roles: loan officer only; all rules enforced in the backend.

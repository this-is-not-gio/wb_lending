## Why
The prototype's new-application Submit card has three actions: Submit application, Save draft and Cancel. Ours has no way to stop halfway, so an officer who is missing a document or a figure loses everything on the page. The prototype keeps the draft and lets the officer resume it later. Authority and completeness rules stay at submission; a draft only stores what the officer has entered.

## What Changes
- **Draft storage (backend):** a new `application_draft` table holds an officer's partly filled application: the customer, and optionally product, amount, tenor and purpose. Documents already uploaded can be attached to the draft. A draft is not an application: it has no status, no reference, no decision and never appears in application lists, work queues or search.
- **Draft API (loan officer only, creator only):** `POST /applications/drafts` saves a draft, `PUT /applications/drafts/:id` replaces it, `GET /applications/drafts` lists the caller's drafts, `GET /applications/drafts/:id` returns one with its documents. Another officer's draft answers 404.
- **Submit a draft:** `POST /applications/drafts/:id/submit` takes the same body as `POST /applications`, applies exactly the same checks (product limits, required documents), creates the application, attaches the documents and removes the draft in one transaction. The existing `POST /applications` is unchanged.
- **Backoffice:** the Submit card gets three buttons: Submit application, Save for later, Cancel. Save for later needs only the customer (a new customer is registered first). `/cases/new?draft=<id>` reopens a draft with its fields and documents filled in. The cases list shows the officer's drafts above the table with a Resume link.
- **Customer registration (backend):** `POST /applicants` (loan officer) registers a walk-in customer; `applicant.employer` is a new optional column (migration `1764800000000-ApplicantEmployer`); `GET /applicants` now also returns date of birth, employer, income, obligations and years as customer for the Customer card.
- **Consent card:** three browser-side confirmations gate Submit only; they are not stored or sent (a recorded assumption, not a backend rule).
- Out of scope: discarding or expiring drafts (the prototype keeps them 30 days), drafts for roles other than loan officer, draft history entries, editing a draft from another channel, the case page for a draft.

## Capabilities
### New Capabilities
- `application-drafts`: saving, listing, resuming and submitting a partly filled application.

### Modified Capabilities
<!-- none: POST /applications and every list keep their behavior -->

## Impact
- `packages/base/src`: new `application/draft.entity.ts`, draft methods on `application.service.ts` (shared create path), routes on `application.controller.ts`, DTOs, migration `1764900000000-ApplicationDrafts` adding `application_draft` and `document.draft_id`, registration in `index.ts`.
- `apps/api/test`: new `application-drafts.spec.ts`.
- `apps/backoffice`: `cases/new/` (form, page), `cases/page.tsx` (drafts block), `actions.ts`, `lib/api.ts`, `lib/types.ts`.
- Docs: `docs/CONTEXT.md` assumptions, `docs/AI_LOG.md`. Builds on `application-documents` (documents attach to a draft). No PRD requirement ID covers drafts; they come from the prototype.

# Tasks

## 1. Data model

- [x] 1.1 Add `ApplicationDraft` entity and migration `1764900000000-ApplicationDrafts` (table `application_draft`; `document.draft_id` nullable FK `ON DELETE SET NULL`); register entity and migration in `packages/base/src/index.ts`; verify the migration runs and reverts on a scratch database and `pnpm build` passes.

## 2. Draft API

- [x] 2.1 Add DTOs (`SaveDraftDto`: applicantId required; productId, amount, tenorMonths, purpose, documentIds optional with the same validators as `CreateApplicationDto`) and service methods save, replace, list, get; routes `POST/PUT/GET applications/drafts`, `GET applications/drafts/:id` (LOAN_OFFICER, declared before `:id`); verify with `apps/api/test/application-drafts.spec.ts` scenarios: save with only a customer, save everything, unknown customer or product, amount outside limits, not a loan officer.
- [x] 2.2 Document handling for drafts (own unattached or already on this draft; replace set releases removed documents); verify scenarios: another officer's document, document already on an application.
- [x] 2.3 Privacy: list returns only the caller's drafts newest first, other officers get 404, drafts never appear in `GET /applications`, search or `GET /applications/:id`; verify scenarios: list own drafts, another officer's draft, not in application lists, resume returns every saved field and document metadata.
- [x] 2.4 `POST applications/drafts/:id/submit` through the shared create path (accept the draft's documents, delete the draft and clear `draft_id` in the same transaction); verify scenarios: submit a complete draft, missing required document leaves the draft untouched, submitted twice gives 404. Run the full API suite with `--runInBand`.

## 3. Backoffice

- [x] 3.1 `lib/types.ts` (`DraftSummary`, `DraftDetail`), `lib/api.ts` (list and get drafts), `actions.ts` (`saveDraft`, `submitDraft`); verify `tsc` is clean.
- [x] 3.2 Form: Submit card with Submit application, Save for later, Cancel in that order; Save for later validates only the customer, registers a new customer once, saves or replaces the draft and goes to `/cases`; `/cases/new?draft=<id>` prefills fields and uploads and submits through `submitDraft`; verify form tests for: three buttons in order, save with a new customer, save without a customer shows errors and saves nothing, resume and submit.
- [x] 3.3 Cases list: "My drafts" block above the table with a Resume link (hidden when there are none); verify with a component test.

## 4. Docs

- [x] 4.1 `docs/CONTEXT.md` assumptions (draft is not an application, new customer registered at Save for later, no expiry or discard, orphaned documents) and `docs/AI_LOG.md` entry (why a separate table); verify both mention the decision.

## 5. Added during review
- [x] 5.1 Spec coverage for `POST /applicants`, the `employer` column and the picker fields (`apps/api/test/applicants.spec.ts`), and for the browser-side Consent card; `application-documents` proposal, design and spec updated to the built layout.

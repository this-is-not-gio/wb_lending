# Design

## Context
See proposal.md. `application` rows are always real applications: `product_id`, `amount_centavos`, `tenor_months` and `purpose` are NOT NULL and every queue, decision and booking step reads them. Documents (`application-documents`) are stored in `document`, attached to an application through `application_id` and checked unattached at create time.

## Goals / Non-Goals
**Goals:** a draft that cannot affect any existing flow; submission that reuses the creation checks unchanged.
**Non-Goals:** draft expiry or delete, drafts for other roles, per-field history, offline sync.

## Decisions
- **Separate table, not a DRAFT status.** A `DRAFT` row in `application` would need four nullable columns and a filter in every list, queue and search, and would give drafts a reference and history rows. A separate `application_draft` table leaves `application` and its types untouched. Alternative rejected: status DRAFT.
- **Documents attach to a draft through `document.draft_id`** (nullable, `ON DELETE SET NULL`). A document is on a draft or an application, never both: creating the application sets `application_id` and clears `draft_id` in the same statement.
- **Submit reuses the create path.** `create()` becomes an internal method taking an optional draft id. With a draft id it also accepts documents already on that draft, loads the draft inside the transaction, and deletes it after attaching. Same limits, same document coverage check, same history row "Application submitted", same decision call. A concurrent second submit finds no draft and answers 404.
- **Draft validation is lenient only on completeness.** Existence of applicant and product, positive integers, text length and product limits (when product, amount and tenor are all present) are checked; missing product, amount, tenor, purpose or documents are allowed. The authoritative completeness check stays at submission.
- **Private to the creator, 404 for others.** Avoids confirming that another officer's draft exists. Role check is LOAN_OFFICER on every draft route.
- **Routes `applications/drafts...` are declared before `applications/:id`** so `drafts` is never parsed as an id.
- **Backoffice Save for later** validates only the customer fields, registers a new customer with the existing once-per-payload guard, then saves. Amount, tenor and purpose are sent only when they parse; the API remains the authority.
- Activity history is per application, so saving a draft writes none; the "Application submitted" row is written at submit as today.

## Risks / Trade-offs
- Documents uploaded for a draft that is never submitted stay in the table (same accepted risk as unattached uploads) → noted in `docs/CONTEXT.md`.
- No discard or expiry: drafts accumulate → out of scope, listed in the proposal.
- A draft stores the customer id only; a new customer is registered at Save for later (a real applicant row even if the application is never submitted) → noted in `docs/CONTEXT.md`.

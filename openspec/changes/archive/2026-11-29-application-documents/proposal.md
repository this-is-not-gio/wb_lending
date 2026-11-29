## Why
The prototype's new-application screen captures the customer's documents before submitting, and its right-hand column ends with a Consent card and a Submit card. Our page has no documents at all: the officer submits amount, tenor and purpose, and the case shows nothing an approver can check against. We want the officer to upload the documents the product requires, in the place where the prototype asks for consent, with Submit below that section, and the backend to refuse a submission that is missing any of them.

## What Changes
- **Product configuration:** each product lists the document types it requires. PL requires a Government ID and the latest month's payslip.
- **Document upload API:** `POST /documents` (loan officer, multipart) accepts one PDF, JPG or PNG up to 10 MB and stores it with its type, file name, size, content type, uploader and time. Type and size are checked in the backend from the file's bytes, not only its declared type. `GET /documents/:id/content` lets any signed-in staff role download it.
- **Create application requires documents:** `POST /applications` takes `documentIds`. The backend rejects with 422 (problem details naming each missing document) when any document type the product requires is not covered, or when a document is unknown, already attached, or uploaded by another officer. Valid documents are attached in the same transaction that stores the application. **BREAKING** for API clients: `documentIds` is now required.
- **Case data:** `GET /applications/:id` returns the attached documents' metadata.
- **New application page (backoffice):** a two-column layout like the prototype. Left: **Customer** (applicant) and **Loan request** (product, amount, tenor, purpose; fields unchanged). Below them: **Required documents** (one row per document the selected product needs: upload, file name and size, replace or remove; client-side type and size hints), Right: **Consent** (three browser-side confirmations, see `application-drafts`) then **Submit** (explanation, Submit application, Cancel). Submit is disabled until every required document is uploaded; the backend enforces it regardless.
- **Case page:** the Documents card lists the attached documents with a download link, replacing the "Phase 2" empty state planned in `case-view`.

## Capabilities
### New Capabilities
- `application-documents`: required document types per product, uploading and storing documents, attaching them to an application, listing and downloading them.

### Modified Capabilities
- `loan-application`: "Create an application" and "Validate against product limits and completeness" now require the product's documents.
- `case-view`: "Activity history and documents" lists attached documents instead of the "Phase 2" empty state (archive after `case-view`).

## Impact
- `packages/base/src`: new `documents/` module (entity, service, controller), a migration adding `document` and `product.required_documents`, seed update for PL, `application.service.ts` create and get, `application.dto.ts`.
- `apps/api/test`: a new `application-documents.spec.ts`; `helpers.ts` gains an upload helper and every existing test that creates an application passes `documentIds`.
- `apps/backoffice`: `cases/new/` rewritten; a multipart server action; `next.config.ts` raises the server action body limit; the case-view Documents card.
- Depends on `case-view` for the Documents card (task 6 runs after `case-view` is merged). Independent of `work-queues`.
- Synthetic files only; no OCR, virus scanning or e-sign.

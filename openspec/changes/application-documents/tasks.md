## 1. Data and configuration
- [ ] 1.1 Add `packages/base/src/documents/document-type.ts` (`GOVERNMENT_ID`, `PAYSLIP`) and `document.entity.ts` per design decision 2 (`content` with `select: false`)
- [ ] 1.2 Add `requiredDocuments` (jsonb, default `[]`) to `Product`; return it from `GET /products`
- [ ] 1.3 Add migration `1764700000000-ApplicationDocuments` (document table, index, product column, PL requirement) and register entity + migration in `packages/base/src/index.ts`; update `seed/seed.ts` so PL has the two requirements

## 2. Upload and download API
- [ ] 2.1 Add `documents/` service, controller and module (design decisions 5, 7, 8); register in `modules.ts`
- [ ] 2.2 `POST /documents` (LOAN_OFFICER): multer memory storage, 10 MB limit → 413 problem details, `type` validated (400), magic-byte content type (422), file name sanitised
- [ ] 2.3 `GET /documents/:id/content` (all roles): stored bytes, content type, `Content-Disposition`; 404 for unknown or malformed ids

## 3. Create application requires documents
- [ ] 3.1 Add `documentIds` to `CreateApplicationDto` (design decision 1)
- [ ] 3.2 In `ApplicationService.create`, validate and attach documents (design decision 6), including the affected-row check inside the transaction
- [ ] 3.3 In `ApplicationService.get`, return `documents` (design decision 7)

## 4. API tests
- [ ] 4.1 In `apps/api/test/helpers.ts`, add small synthetic PDF/PNG buffers, `uploadDocument(ctx, token, type, file?)` and `createApplicationWithDocs(ctx, token, overrides?)`; update every existing test that creates an application (loan-application, decisioning, review-approval, booking, case-activity, staff-access, application-search) to use it. No assertion changes beyond that
- [ ] 4.2 Add `apps/api/test/application-documents.spec.ts` covering every Scenario in `application-documents` "Required documents per product", "Upload a document", "Attach required documents on submission", "View and download documents", and the new "Required document missing" and updated "Incomplete application" Scenarios in `loan-application`; assert nothing is stored on each rejection. For "Another officer's document", insert a second LOAN_OFFICER staff row directly in the test (test-only fixture, no seed or staff-access change), sign it in with `tokenFor`, and upload with it

## 5. New application page
- [ ] 5.1 `lib/types.ts`: `Product.requiredDocuments`, `DocumentView`, `ApplicationDetail.documents`
- [ ] 5.2 `lib/api.ts` `apiUpload`; `app/actions.ts` `uploadDocument(formData)` and `documentIds` in `createApplication`; `next.config.ts` server action body limit 11 MB (design decision 9)
- [ ] 5.3 `app/api/documents/[id]/route.ts` download proxy with the session token
- [ ] 5.4 Rewrite `cases/new/page.tsx` and `form.tsx` to the layout in design decision 10, splitting the document rows into `cases/new/required-documents.tsx`; extend `application-schema.ts` with `documentIds`
- [ ] 5.5 Tests (Vitest, jsdom, server actions mocked): no product → hint and Submit disabled; PL → two rows; uploading both enables Submit and the submit payload includes both ids; a rejected upload shows the error on its row; a 12 MB file is refused client-side without calling the action; changing product clears uploads the new product does not need. Update `application-schema` tests for `documentIds`

## 6. Case page (after `case-view` is merged)
- [ ] 6.1 Update `components/case/documents-card.tsx` per design decision 11 and its test in `cases/[id]/page.test.tsx` covering the `case-view` delta Scenarios "Documents listed" and "Case without documents" (use a mocked application with `documents: []` for the latter, since the API can no longer create one; assert no "Phase 2" label)

## 7. Verify
- [ ] 7.1 `pnpm test` (api e2e + backoffice) and `pnpm build` pass
- [ ] 7.2 Manual with API and backoffice running: create a PL application for Maria with a real PDF and a ~5 MB JPG; try a `.txt` renamed to `.pdf` and an 11 MB file (both refused); try submitting via the API without a payslip (422); open the case as an approver and download both files
- [ ] 7.3 `docs/AI_LOG.md` entry: why two-step upload, why `bytea`, consent card dropped, orphaned uploads accepted; `docs/CONTEXT.md` Assumptions: PL requires Government ID + latest payslip, documents are synthetic, no OCR

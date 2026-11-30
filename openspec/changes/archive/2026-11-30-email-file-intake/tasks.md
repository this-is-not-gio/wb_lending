## 1. Pure rules
- [x] 1.1 `intake/csv.ts` `parseCsv` (design 1) with unit tests: quoted fields, commas in quotes, CRLF, empty trailing line, missing header column
- [x] 1.2 Peso parsing to integer centavos (design 2) with unit tests: "120000.50" → 12,000,050; "abc" and "1.234" flagged
- [x] 1.3 `draftFlags` (design 5) with unit tests: missing product/amount/tenor, amount outside limits message, missing documents, none when complete
- [x] 1.4 `intake/row.ts` `validateRow` (design 2) with unit tests: valid row, "date of birth missing" reject, unknown product flag, amount above limit flag

## 2. Data
- [x] 2.1 Migration: draft `source`, `flags`, `intake_batch_id`; `intake_batch` table (design 6); `draft_history` with append-only trigger (design 7)
- [x] 2.2 Entities and `IntakeModule` registered in `modules.ts` — verify: build

## 3. API
- [x] 3.1 `saveDraft` stores source "Form" and flags and writes draft history; `listDrafts` / `getDraft` return `source` and `flags`
- [x] 3.2 `POST /intake/spreadsheets` (design 3)
- [x] 3.3 `POST /intake/email-bundles` (design 4)
- [x] 3.4 `GET /intake/batches` (design 7); `submitDraft` writes "Created from <source>" and the "Submitted" draft history row (design 7, 8)

## 4. API tests (`apps/api/test/email-file-intake.spec.ts`, plus `application-drafts.spec.ts`)
- [x] 4.1 Spreadsheet: "Three rows imported", "Wrong header", "File too large" (over 1 MB, over 200 rows, non-CSV), "Not a loan officer"
- [x] 4.2 Customers: "Existing customer reused", "Row without a customer"
- [x] 4.3 Loan fields: "Amount above product limit", "Peso amount converted exactly"
- [x] 4.4 Email: "Bundle with documents", "Bundle missing a document", another officer's document 422, "Invalid sender", "Only loan officers use intake"
- [x] 4.5 Batches: "Batch result", "Batches are private", list capped at 20, import history row per draft
- [x] 4.6 Pipeline: "Submit an imported draft" (decision runs, history text), "Flagged draft still checked"
- [x] 4.7 Drafts: "Form draft source", "Flags clear when fixed", "Draft history" (DB rejects UPDATE/DELETE), "Source in the application history", list returns source and flags; existing draft tests keep passing

## 5. Backoffice
- [x] 5.1 `lib/api.ts` `uploadSpreadsheet`, `createEmailBundle`, `listBatches`; types; server actions in `app/intake/actions.ts`
- [x] 5.2 `lib/nav.ts` "Email and file intake" for loan officers (design 10) and sidebar icon
- [x] 5.3 `app/intake/page.tsx`, `components/intake/upload-spreadsheet.tsx`, `email-bundle-dialog.tsx`, `batch-banner.tsx`, `intake-drafts-table.tsx` (design 9)
- [x] 5.4 `docs/samples/partner-salary-loans.csv` (design 11)

## 6. UI tests (Vitest, API and actions mocked)
- [x] 6.1 `app/intake/page.test.tsx`: "Upload from the screen", "Review and submit opens the draft", "Nothing imported yet"
- [x] 6.2 Sidebar tests: "Officer sees New application" (now with Email and file intake), "Approver does not see New application", "Current page is active", "Switch role"

## 7. Verify
- [x] 7.1 `pnpm test` and `pnpm build` pass
- [ ] 7.2 Manual (not run by the builder: dev servers were out of scope; see the report): Paolo uploads the sample CSV → banner and drafts as expected, rejected row listed → Review and submit a draft, add documents, submit → case created and decided, history shows the source. Email bundle for Grace Villamor with both documents → draft complete → submit. Rina and Marco do not see the menu and get 403 on the intake endpoints
- [x] 7.3 `docs/CONTEXT.md` Assumptions: intake is CSV only, no OCR, customer matched by name + date of birth, loan officers do intake (no branch officer role), drafts belong to the uploader; update the OCR out-of-scope line. `docs/AI_LOG.md`: OCR replaced by structured CSV; batch is the import record (design 7)

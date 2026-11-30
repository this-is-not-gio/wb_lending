## Why
The PRD's flow F4 (LND-INT-010, P1, "Email and file intake") covers applications that do not start at the new application form: a partner such as an employer's HR team sends a spreadsheet of loan requests, or a customer emails a bundle of documents. Staff upload it, the system turns it into draft applications, and staff review and submit each one into the same decision pipeline. The prototype's Email and file intake screen shows this: two upload actions, an extraction banner, and a Drafts table with Source and Extraction columns and "Review and submit".

We already have drafts (`application-drafts`) and documents (`application-documents`), but no way to create many drafts from a file, and no record of where a draft came from. `docs/CONTEXT.md` puts OCR out of scope for the MVP, so this change reads structured files instead of scanning images.

## What Changes
- **Partner spreadsheet import (backend):** a loan officer uploads a CSV with fixed columns (customer and loan fields). Each valid row becomes a draft owned by that officer, with the customer matched by full name and date of birth or registered. Rows without the customer fields are not imported and are reported with the reason. Loan fields that are missing or outside product limits are left empty on the draft and flagged.
- **Email bundle intake (backend):** a loan officer creates one draft from an emailed bundle: a customer (existing or new), the sender and subject, optional loan fields, and the uploaded documents. Missing required documents are flagged.
- **Source and extraction flags on drafts:** each draft records its source (form, "Partner spreadsheet, row 3", or "Email from …") and its flags, recomputed when the draft is saved. Submitting still runs every existing check.
- **Intake batches:** each upload is stored with file name, row counts and per-row result. Every draft created, saved, imported or submitted writes an append-only draft history row (actor, action, from→to, time), and on submit the application's history notes the intake source.
- **Email and file intake screen (`/intake`):** header actions "Upload partner spreadsheet" and "Upload email bundle", a result banner ("<file> · 4 imported · 1 needs attention · 1 not imported"), and a Drafts table (Applicant, Product, Amount, Source, Extraction, Action "Review and submit" opening the existing draft form). Sidebar entry for loan officers.

## Capabilities
### New Capabilities
- `email-file-intake`: spreadsheet import, email bundle intake, intake batches, the intake screen.

### Modified Capabilities
- `application-drafts`: drafts carry a source and extraction flags; the list returns them; draft changes write draft history; submit records the source in the application history.
- `backoffice-ui`: sidebar adds "Email and file intake" for loan officers.

## Impact
- `packages/base/src/intake/` (new module: controller, service, pure CSV parser and row validator); `application_draft` gets `source`, `flags`, `intake_batch_id`; new tables `intake_batch` and append-only `draft_history`; migration.
- `apps/api/test/email-file-intake.spec.ts`.
- `apps/backoffice`: `app/intake/`, `components/intake/`, `lib/nav.ts`, `lib/api.ts`; the drafts list shows Source and flags.
- A synthetic sample file `docs/samples/partner-salary-loans.csv` (Cordillera Foods, 5 rows: 4 imported, one of them flagged, and 1 not imported) for the demo.
- **Sequencing:** `lib/nav.ts` and the sidebar spec are also changed by `booking-workspace` and `credit-committee`. Can be built in parallel; the second to merge resolves a small conflict.
- **Out of scope:** OCR of images or PDFs, reading real mailboxes, XLSX files (CSV only), virus scanning, a branch officer role (loan officers do intake), bulk submit (each draft is reviewed and submitted on its own).

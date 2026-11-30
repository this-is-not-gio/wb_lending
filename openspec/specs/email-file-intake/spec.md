# email-file-intake Specification

## Purpose

TBD - created by archiving change email-file-intake. Update Purpose after archive.

## Requirements

### Requirement: Import a partner spreadsheet
A loan officer SHALL be able to upload a CSV (at most 1 MB, 200 rows) with columns `full_name`, `date_of_birth`, `employer`, `monthly_income`, `monthly_obligations`, `product`, `amount`, `tenor_months`, `purpose` (amounts in pesos). Each row with a valid customer SHALL become a draft owned by that officer, source "Partner spreadsheet, row N". A non-CSV file, too many rows or missing columns SHALL get 422 with nothing stored; other roles 403.

#### Scenario: Three rows imported
- **WHEN** Paolo Tan uploads the Cordillera Foods file with three valid rows
- **THEN** three drafts are created for Paolo with sources "Partner spreadsheet, row 2" to "row 4" and the response reports 3 imported, 0 not imported

#### Scenario: Wrong header
- **WHEN** the file has no `amount` column
- **THEN** the response is 422 naming the missing column and no draft is created

#### Scenario: Not a loan officer
- **WHEN** Rina Aquino or Marco Bautista uploads a spreadsheet
- **THEN** each gets 403

#### Scenario: File too large
- **WHEN** the file is over 1 MB, has more than 200 rows, or is not CSV
- **THEN** the response is 422 and nothing is stored

### Requirement: Customers matched or registered
For each row the system SHALL use the existing customer with the same full name (case-insensitive) and date of birth, or otherwise register a new customer with the row's details as `POST /applicants` does. A row without a full name, a valid past date of birth or a monthly income SHALL NOT be imported and SHALL be reported with its row number and reason.

#### Scenario: Existing customer reused
- **WHEN** a row names Maria Santos with her seeded date of birth
- **THEN** the draft uses the seeded Maria Santos and no customer is registered

#### Scenario: Row without a customer
- **WHEN** row 3 has no date of birth
- **THEN** it is reported "Row 3: date of birth missing", no draft or customer is created for it, and the other rows are imported

### Requirement: Loan fields checked and flagged
Loan fields SHALL be checked against the product as for a draft. A product code that does not exist, or an amount or tenor that is missing, not a number or outside the product limits, SHALL leave that field empty on the draft and add a flag naming it. Peso amounts SHALL be converted to integer centavos without floating point.

#### Scenario: Amount above product limit
- **WHEN** a PL row asks for 750000
- **THEN** the draft is created without an amount and flagged "Amount outside product limits (₱20,000–₱500,000)"

#### Scenario: Peso amount converted exactly
- **WHEN** a row has amount "120000.50"
- **THEN** the draft amount is 12,000,050 centavos

### Requirement: Email bundle intake
A loan officer SHALL be able to create one draft from an emailed bundle by giving a customer (existing id, or new customer details), the sender and subject, optional loan fields, and uploaded document ids. The draft source SHALL be "Email from <sender>". The same document and limit checks as saving a draft SHALL apply.

#### Scenario: Bundle with documents
- **WHEN** Paolo creates an email bundle draft for a new customer Grace Villamor from "grace.villamor@example.com" with a Government ID and a payslip
- **THEN** Grace is registered, a draft is created with both documents and source "Email from grace.villamor@example.com", and it has no document flags

#### Scenario: Bundle missing a document
- **WHEN** the bundle has only a Government ID
- **THEN** the draft is flagged "Missing document: payslip"

#### Scenario: Invalid sender
- **WHEN** the sender is "not-an-email"
- **THEN** the response is 400 and nothing is stored

#### Scenario: Only loan officers use intake
- **WHEN** Rina Aquino creates an email bundle or lists batches
- **THEN** each gets 403

### Requirement: Intake batches are recorded
Each spreadsheet import and email bundle SHALL be stored as an intake batch with the officer, kind, file name or subject, time, counts imported and not imported, and the reason for each row not imported. Each created draft SHALL link to its batch. Each created draft SHALL get a draft history row ("Imported from Partner spreadsheet, row N", the officer, no status → `DRAFT`, time). A loan officer SHALL be able to list only their own batches, newest first, at most 20.

#### Scenario: Batch result
- **WHEN** Paolo uploads a file with 3 valid rows and 1 row without a customer
- **THEN** the batch shows 3 imported and 1 not imported with its reason, each draft links to it and has its import history row, and the batch is first in Paolo's list

#### Scenario: Batches are private
- **WHEN** another loan officer lists batches
- **THEN** Paolo's batch is not listed

### Requirement: Imported drafts enter the standard pipeline
An imported draft SHALL be completed and submitted through the existing draft form and submit endpoint with every existing check. On submit the application SHALL run the automated decision like any other, and its activity history SHALL note the intake source.

#### Scenario: Submit an imported draft
- **WHEN** Paolo opens an imported draft, adds the required documents and submits
- **THEN** an application is created, the decision runs, and its history includes "Created from Partner spreadsheet, row 2"

#### Scenario: Flagged draft still checked
- **WHEN** Paolo submits an imported draft that still has no amount
- **THEN** the response is 422 and the draft still exists

### Requirement: Email and file intake screen
The backoffice SHALL have an Email and file intake screen for loan officers with the actions "Upload partner spreadsheet" and "Upload email bundle", a banner with the last batch result, the rows not imported with reasons, and a Drafts table with Applicant, Product, Amount and tenor, Source, Extraction ("Complete" or the flags) and a "Review and submit" action that opens the draft.

#### Scenario: Upload from the screen
- **WHEN** Paolo uploads the sample spreadsheet
- **THEN** the banner shows "partner-salary-loans.csv · 4 imported · 1 needs attention · 1 not imported" and the four drafts appear in the table

#### Scenario: Review and submit opens the draft
- **WHEN** Paolo selects "Review and submit" on a draft
- **THEN** the new application page opens filled in from that draft

#### Scenario: Nothing imported yet
- **WHEN** Paolo has no drafts
- **THEN** the screen says "No drafts yet. Upload a spreadsheet or email bundle to start."

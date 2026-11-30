## MODIFIED Requirements

### Requirement: Drafts are private to their officer
Only the officer who created a draft SHALL be able to list, read, update or submit it; for anyone else the draft SHALL be reported as not found. Drafts SHALL NOT appear in application lists, search, or by application id.

#### Scenario: List own drafts
- **WHEN** an officer lists drafts
- **THEN** the system returns only that officer's drafts, newest first, each with customer name, product and amount when set, source, extraction flags, and last saved time

#### Scenario: Another officer's draft
- **WHEN** an officer reads, updates or submits a draft created by another officer
- **THEN** the system responds 404

#### Scenario: Not in application lists
- **WHEN** any user lists or searches applications
- **THEN** no draft appears, and a draft id used on the application read endpoint responds 404

### Requirement: Submit a draft
A loan officer SHALL be able to submit a draft with the same body and the same checks as creating an application. On success the system SHALL create the application with its documents attached, run the automated decision as for any new application, and remove the draft, all as one saved result. The application history SHALL include "Created from <source>" and the draft history SHALL record the submit. On any failure the draft and its documents SHALL be unchanged.

#### Scenario: Submit a complete draft
- **WHEN** the officer submits a draft with valid details and every required document
- **THEN** the system responds 201 with the new application, the draft no longer exists, and the documents belong to the application

#### Scenario: Missing a required document
- **WHEN** the officer submits a draft without a document the product requires
- **THEN** the system responds 422 naming the missing document and the draft still exists

#### Scenario: Submitted twice
- **WHEN** a draft is submitted a second time
- **THEN** the system responds 404 and creates no second application

#### Scenario: Source in the application history
- **WHEN** the officer submits a draft imported from "Partner spreadsheet, row 2"
- **THEN** the application history includes "Created from Partner spreadsheet, row 2" and the draft history ends with "Submitted" (`DRAFT` → `SUBMITTED`)


## ADDED Requirements

### Requirement: Draft source and extraction flags
Every draft SHALL record its source: "Form" when saved from the new application page, or its intake source. Every draft SHALL carry extraction flags: each loan field missing or outside product limits, and each required document not attached. Flags SHALL be recomputed on each save and the source SHALL never change. Every draft creation, save, import and submit SHALL write an append-only draft history row with actor, action, from→to and time.

#### Scenario: Form draft source
- **WHEN** an officer saves a draft from the new application page with only a customer
- **THEN** its source is "Form" and it is flagged for product, amount, tenor and the missing documents

#### Scenario: Draft history
- **WHEN** an officer saves a new draft and later saves it again
- **THEN** the draft history has "Draft saved" (no status → `DRAFT`) and "Draft updated" (`DRAFT` → `DRAFT`), each with the officer and time, and the rows cannot be updated or deleted

#### Scenario: Flags clear when fixed
- **WHEN** an imported draft flagged for its amount is saved with a valid amount and every required document
- **THEN** it has no flags and its source is unchanged

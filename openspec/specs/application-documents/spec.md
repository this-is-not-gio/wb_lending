# application-documents Specification

## Purpose

TBD - created by archiving change application-documents. Update Purpose after archive.

## Requirements

### Requirement: Required documents per product
Each product SHALL list the document types it asks for, each with a type code and a label. These documents are optional: they are shown as suggested uploads and SHALL NOT block submission. Product PL SHALL list `GOVERNMENT_ID` ("Government ID") and `PAYSLIP` ("Payslip (latest month)"). The product list SHALL return these.

#### Scenario: PL requires an ID and a payslip
- **WHEN** a signed-in user requests the product list
- **THEN** product PL lists documents `GOVERNMENT_ID` "Government ID" and `PAYSLIP` "Payslip (latest month)"

### Requirement: Upload a document
A loan officer SHALL be able to upload one file with a document type. The system SHALL accept only PDF, JPEG or PNG files, decided from the file's content, of at most 10 MB, and SHALL store the file with its type, original file name, size, content type, uploader and upload time. Other roles SHALL be refused. Rejected files SHALL NOT be stored.

#### Scenario: Valid upload
- **WHEN** a loan officer uploads a 200 KB PDF as `PAYSLIP`
- **THEN** the system responds 201 with the document id, type, file name, size and content type `application/pdf`

#### Scenario: Wrong file type
- **WHEN** a loan officer uploads a text file renamed to `payslip.pdf`
- **THEN** the system responds 422 saying only PDF, JPG or PNG files are accepted, and nothing is stored

#### Scenario: File too large
- **WHEN** a loan officer uploads an 11 MB PDF
- **THEN** the system responds 413 saying the limit is 10 MB, and nothing is stored

#### Scenario: Unknown document type or no file
- **WHEN** a loan officer uploads without a file, or with a type that is not a known document type
- **THEN** the system responds 400 and nothing is stored

#### Scenario: Not a loan officer
- **WHEN** an approver uploads a document
- **THEN** the system responds 403

### Requirement: Attach required documents on submission
Creating an application SHALL accept an optional list of uploaded document ids, which MAY be empty or omitted and need not cover the document types the product lists. The system SHALL NOT reject an application for a missing document. It SHALL reject the application with 422 when a document id is unknown, already attached to an application, or was uploaded by another user. On success the documents SHALL be attached to the application in the same transaction that stores it.

#### Scenario: Missing payslip
- **WHEN** a loan officer creates a PL application with only a Government ID document, or with no documents
- **THEN** the application is created and viewing it lists only the documents given

#### Scenario: Document already used
- **WHEN** a loan officer creates an application with a document already attached to another application
- **THEN** the system responds 422 and no application is stored

#### Scenario: Another officer's document
- **WHEN** a loan officer creates an application with a document uploaded by a different user
- **THEN** the system responds 422 and no application is stored

#### Scenario: Documents attached
- **WHEN** a loan officer creates a PL application with a Government ID and a payslip they uploaded
- **THEN** the application is created and viewing it lists both documents with type, file name, size and upload time

### Requirement: View and download documents
Viewing an application SHALL list its attached documents (id, type, label, file name, size, content type, uploader, upload time). Any signed-in staff role SHALL be able to download a document's file with its stored content type and file name.

#### Scenario: Approver downloads a payslip
- **WHEN** an approver downloads a payslip attached to an application
- **THEN** the response has the stored content type and file name and the same bytes that were uploaded

#### Scenario: Unknown or malformed document id
- **WHEN** a signed-in user downloads a document id that does not exist or is not a valid UUID
- **THEN** the system responds 404

### Requirement: New application page with required documents
The new application page SHALL show Customer, Loan request and, below them, a Documents (optional) section for the selected product on the left, and Consent and Submit sections on the right. The Consent section is a browser-side confirmation only (see application-drafts). Each document row SHALL be marked optional and allow uploading, replacing and removing a file and show its name and size. Submit application SHALL NOT depend on any document being uploaded.

#### Scenario: No product selected
- **WHEN** a loan officer opens the page and has not chosen a product
- **THEN** the Documents section asks them to choose a product first

#### Scenario: Documents listed for PL
- **WHEN** the officer selects product PL
- **THEN** the Documents section shows "Government ID" and "Payslip (latest month)", each marked optional with an upload action

#### Scenario: Submit enabled when complete
- **WHEN** the form is valid, with all, some or none of the documents uploaded
- **THEN** Submit application is enabled and submitting sends the uploaded document ids, if any

#### Scenario: Upload rejected
- **WHEN** an upload is rejected by the backend
- **THEN** the document row shows the backend's error and stays not uploaded

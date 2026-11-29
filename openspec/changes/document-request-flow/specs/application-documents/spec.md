## MODIFIED Requirements

### Requirement: Required documents per product
Each product SHALL list the document types it asks for, each with a type code and a label. These documents are optional: they are shown as suggested uploads and SHALL NOT block submission. Product PL SHALL list `GOVERNMENT_ID` ("Government ID") and `PAYSLIP` ("Payslip (latest month)"). The product list SHALL return these.

#### Scenario: PL requires an ID and a payslip
- **WHEN** a signed-in user requests the product list
- **THEN** product PL lists documents `GOVERNMENT_ID` "Government ID" and `PAYSLIP` "Payslip (latest month)"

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

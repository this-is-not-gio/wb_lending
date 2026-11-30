# application-drafts Specification

## Purpose

Lets a loan officer save a partly filled application and come back to finish and submit it later, without weakening any check that applies at submission.

## Requirements

### Requirement: Save a draft
A loan officer SHALL be able to save a draft that holds a known customer and, optionally, a product, an amount in integer centavos, a tenor and a purpose, plus uploaded documents. A draft SHALL NOT have a status, reference or decision and SHALL NOT run any decision. Other roles SHALL receive 403.

#### Scenario: Save with only a customer
- **WHEN** a loan officer saves a draft with only an applicant id
- **THEN** the system responds 201 with the draft id, stores no application and runs no decision

#### Scenario: Save with everything filled in
- **WHEN** a loan officer saves a draft with applicant, product, amount, tenor, purpose and document ids
- **THEN** the draft stores them and the documents are attached to the draft

#### Scenario: Unknown customer or product
- **WHEN** a loan officer saves a draft with an applicant or product id that does not exist
- **THEN** the system responds 422 naming what is unknown and stores nothing

#### Scenario: Amount outside product limits
- **WHEN** a draft has a product and an amount or tenor outside that product's limits
- **THEN** the system responds 422 with the same limit message as application creation

#### Scenario: Not a loan officer
- **WHEN** an approver saves a draft
- **THEN** the system responds 403

### Requirement: Draft documents
Documents attached to a draft SHALL be unattached uploads made by the same officer, or already on that draft. Saving a draft again SHALL replace its document set; a document left out SHALL be released from the draft.

#### Scenario: Saving again releases a left-out document
- **WHEN** a draft holding two documents is saved again with only one of them
- **THEN** the draft returns only that one and the other document is free to use again

#### Scenario: Another officer's document
- **WHEN** a draft is saved with a document uploaded by a different officer
- **THEN** the system responds 422 and the draft is not changed

#### Scenario: Document already on an application
- **WHEN** a draft is saved with a document that is attached to an application
- **THEN** the system responds 422 and the draft is not changed

### Requirement: Drafts are private to their officer
Only the officer who created a draft SHALL be able to list, read, update or submit it; for anyone else the draft SHALL be reported as not found. Drafts SHALL NOT appear in application lists, search, or by application id.

#### Scenario: List own drafts
- **WHEN** an officer lists drafts
- **THEN** the system returns only that officer's drafts, newest first, each with customer name, product and amount when set, and last saved time

#### Scenario: Another officer's draft
- **WHEN** an officer reads, updates or submits a draft created by another officer
- **THEN** the system responds 404

#### Scenario: Not in application lists
- **WHEN** any user lists or searches applications
- **THEN** no draft appears, and a draft id used on the application read endpoint responds 404

### Requirement: Resume a draft
The system SHALL return a draft with its customer, product, amount, tenor, purpose and attached documents' metadata so the form can be filled in again.

#### Scenario: Resume
- **WHEN** the creating officer reads a saved draft
- **THEN** the response contains every saved field and the metadata of each attached document

### Requirement: Submit a draft
A loan officer SHALL be able to submit a draft with the same body and the same checks as creating an application. Documents are optional, so a draft with none or only some of the product's listed documents SHALL be submittable. On success the system SHALL create the application with its documents attached, run the automated decision as for any new application, and remove the draft, all as one saved result. On any failure the draft and its documents SHALL be unchanged.

#### Scenario: Submit a complete draft
- **WHEN** the officer submits a draft with valid details and every listed document
- **THEN** the system responds 201 with the new application, the draft no longer exists, and the documents belong to the application

#### Scenario: Missing a required document
- **WHEN** the officer submits a draft with valid details but without a document the product lists
- **THEN** the system responds 201, the application has no documents and the draft no longer exists

#### Scenario: Submitted twice
- **WHEN** a draft is submitted a second time
- **THEN** the system responds 404 and creates no second application

### Requirement: Save for later in the backoffice
The new application page SHALL show three actions in the Submit card, in this order: Submit application, Save for later, Cancel. Save for later SHALL need only the customer (a new customer is registered first) and SHALL then show the officer's drafts. Opening a draft SHALL fill in its saved fields and documents. The cases list SHALL show the officer's drafts above the cases with a Resume link.

#### Scenario: Save with a new customer
- **WHEN** the officer fills in a valid new customer and chooses Save for later
- **THEN** the customer is registered, a draft is saved, and the officer lands on the cases list showing that draft

#### Scenario: Save without a customer
- **WHEN** the officer chooses Save for later with no existing customer chosen and the new-customer fields invalid
- **THEN** the customer errors are shown and nothing is saved

#### Scenario: Resume and submit
- **WHEN** the officer opens a draft, completes the page and submits
- **THEN** the application is created from the draft and the officer opens its case

### Requirement: Register a customer
A loan officer SHALL be able to register a walk-in customer with `POST /applicants` giving full name, date of birth (a past ISO date), an optional employer, declared monthly income and monthly obligations in integer centavos. The system SHALL store verified income equal to declared income, 0 years as customer, no bureau file and no sanctions or default flags, and SHALL return the new customer's id and the details given. Other roles SHALL receive 403 and invalid input 400 with nothing stored.

#### Scenario: Register a customer
- **WHEN** a loan officer registers a customer with valid details
- **THEN** the system responds 201 with the customer, who can then be used on an application

#### Scenario: Invalid details
- **WHEN** a loan officer sends a blank name, a future date of birth, or an income that is not a whole number of centavos
- **THEN** the system responds 400 and stores nothing

#### Scenario: Not a loan officer
- **WHEN** an approver registers a customer
- **THEN** the system responds 403

### Requirement: Customer picker details
`GET /applicants` SHALL return, for each customer, id, full name, date of birth, employer, declared monthly income, monthly obligations and years as customer, so the Customer card can show them. It SHALL NOT return sanctions, default, bureau or verified-income data.

#### Scenario: Picker fields
- **WHEN** an authenticated user lists customers
- **THEN** each entry carries the fields above and none of the excluded ones

### Requirement: Consent confirmation is browser-side only
The new application page SHALL show a Consent card with three confirmations and SHALL not send Submit until all are ticked. They are cosmetic: not sent to or stored by the backend, not saved with a draft, and no backend rule depends on them (docs/CONTEXT.md Assumptions).

#### Scenario: Submit without consent
- **WHEN** the officer chooses Submit application with a confirmation unticked
- **THEN** an error asks for all three consents and nothing is sent

#### Scenario: Save for later without consent
- **WHEN** the officer chooses Save for later with no confirmation ticked
- **THEN** the draft is saved

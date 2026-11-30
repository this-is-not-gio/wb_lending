## MODIFIED Requirements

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

# borrower-portal Specification

## Purpose

A lightweight web portal where a borrower signs in (demo access), applies for a loan, answers document requests, follows their application in plain language, and reaches the offer and agreement steps owned by `loan-offer`.

## Requirements

### Requirement: Borrower demo sign-in
The system SHALL let a borrower sign in by choosing a seeded synthetic applicant, with no password (demo access, simulated). The access token SHALL carry role `BORROWER` and the applicant id. An unknown applicant id SHALL be refused with 401 problem-details. The list of applicants offered for sign-in SHALL be public and SHALL show only id and full name.

#### Scenario: Maria signs in
- **GIVEN** the seeded applicant Maria Santos
- **WHEN** the portal posts her applicant id to borrower sign-in
- **THEN** the response is 200 with an access token whose role is `BORROWER` and a user named "Maria Santos"

#### Scenario: Unknown applicant
- **WHEN** the portal posts an id that is not a seeded applicant
- **THEN** the response is 401 problem-details

### Requirement: Borrowers reach only portal routes
A `BORROWER` token SHALL be allowed only on portal routes. Every staff route SHALL refuse it with 403 problem-details, and every portal route SHALL refuse staff tokens with 403 and missing tokens with 401.

#### Scenario: Borrower calls a staff route
- **GIVEN** Maria is signed in as a borrower
- **WHEN** she requests the staff application list
- **THEN** the response is 403 problem-details

#### Scenario: Staff calls a portal route
- **GIVEN** Paolo Tan is signed in as a loan officer
- **WHEN** he requests the borrower's application list
- **THEN** the response is 403 problem-details

### Requirement: Borrowers see only their own applications
Every portal read or action on an application SHALL check that the application's applicant is the signed-in borrower. Another applicant's application SHALL respond 404 and reveal nothing.

#### Scenario: Own applications listed
- **GIVEN** Maria has two applications and Joel Reyes has one
- **WHEN** Maria lists her applications
- **THEN** only her two are returned, newest first, each with reference, product, amount, tenor, borrower status and submitted time

#### Scenario: Someone else's application
- **WHEN** Maria opens Joel's application by id
- **THEN** the response is 404 problem-details

### Requirement: Borrower creates an application
A borrower SHALL be able to apply for themself with product, amount in centavos, tenor, purpose, uploaded document ids, and three consents (credit check, data processing, terms), all of which SHALL be true or the request is refused with 422. The application SHALL go through the same validation and automated decision as an officer-created one, with the borrower as the history actor.

#### Scenario: Consents are stored
- **WHEN** Maria applies with all three consents
- **THEN** the consents are stored with time, terms version and channel `PORTAL`

#### Scenario: Maria applies
- **GIVEN** the bureau is `NORMAL` and Maria uploaded a Government ID and a payslip
- **WHEN** she applies for PL, 15000000 centavos, 24 months, "Home renovation", with all three consents
- **THEN** the response is 201 with status `APPROVED` shown to her as "Approved, preparing your offer", and the case history's first row has actor Maria Santos, role `BORROWER`, to `SUBMITTED`

#### Scenario: Consent missing
- **WHEN** Maria applies without the credit-check consent
- **THEN** the response is 422 naming the missing consent and no application is created

#### Scenario: Outside product limits
- **WHEN** Maria applies for an amount above the product maximum
- **THEN** the response is 422 with the same message staff would get and no application is created

#### Scenario: Applicant cannot be chosen
- **WHEN** Maria's create request includes Joel's applicant id
- **THEN** the application is created for Maria; the applicant always comes from the token

### Requirement: Borrower uploads documents
A borrower SHALL be able to upload documents with the same type, size and content checks as staff uploads. An uploaded document SHALL belong to the borrower until attached, and a borrower SHALL NOT attach a document uploaded by anyone else.

#### Scenario: Upload a payslip
- **WHEN** Maria uploads a PDF payslip
- **THEN** the response is 201 with the document id, type and size

#### Scenario: Attach another person's document
- **WHEN** Maria applies with a document id that Joel uploaded
- **THEN** the response is 422 and no application is created

### Requirement: Borrower-visible status
The portal SHALL show a borrower status with a one-line next action, never the internal status, using the mapping in the scenario below; any status not in the mapping SHALL show "In progress".

#### Scenario: Status mapping
- **WHEN** the borrower opens an application in each internal status
- **THEN** they see: `SUBMITTED` "Submitted"; `REFERRED`, `PENDING_APPROVAL`, `PENDING_COMMITTEE` "In review"; `INFO_REQUESTED` "Action needed"; `APPROVED` "Approved, preparing your offer"; `OFFER_SENT` "Offer ready"; `OFFER_ACCEPTED` "Sign your agreement"; `SIGNED`, `PENDING_CHECKER` "Signed, preparing your loan"; `DISBURSED` "Disbursed"; `DECLINED` "Not approved"; `OFFER_DECLINED` "Offer declined"; `WITHDRAWN` "Withdrawn"

#### Scenario: Approved, offer not sent
- **GIVEN** Maria's case is `APPROVED` and the offer has not been sent
- **WHEN** she opens it in the portal
- **THEN** she sees "Approved, preparing your offer" with the next action "Your application is approved. We are preparing your offer. No action is needed from you." and no accept or decline button

#### Scenario: Case at committee
- **GIVEN** Joel's case is `PENDING_COMMITTEE`
- **WHEN** Joel opens it in the portal
- **THEN** he sees "In review" with the next action "We are reviewing your application. No action is needed from you."

#### Scenario: Unmapped status
- **GIVEN** a case in a status not in the mapping
- **WHEN** the borrower opens it
- **THEN** they see "In progress"

### Requirement: No internal decision detail
Portal responses SHALL NOT contain scores, grades, rule or reason codes, decision records, committee votes, voter names, conditions, minutes, staff notes, or the internal status. A declined application SHALL show only the message "We are unable to approve this application at this time." A committee outcome SHALL appear only as the resulting borrower status.

#### Scenario: Committee approved
- **GIVEN** the committee approved Joel's case with one condition
- **WHEN** Joel opens it
- **THEN** he sees "Approved, preparing your offer" (or "Offer ready" once the offer is sent) and the response contains no vote, voter, condition or minutes

#### Scenario: Declined
- **GIVEN** Joel's case was declined with reason codes
- **WHEN** he opens it
- **THEN** he sees "Not approved" with the fixed message and no reason code

### Requirement: Borrower answers an information request
On an `INFO_REQUESTED` application the borrower SHALL see the open request's items and message and be able to send a response with documents and an optional note. Sending SHALL attach the documents, record the response time and note, and write history "Borrower responded" without changing the status; the officer still marks it complied. An empty response SHALL be 422; no open request SHALL be 409.

#### Scenario: Empty response
- **WHEN** Joel sends a response with no document and no note
- **THEN** the response is 422 and nothing changes

#### Scenario: Joel sends bank statements
- **GIVEN** Joel's case is `INFO_REQUESTED` with item "3 months bank statements"
- **WHEN** he uploads a statement and sends the response
- **THEN** the response is 200, the document is attached to the case, the case stays `INFO_REQUESTED`, and the officer's case page shows the borrower's response time

#### Scenario: Nothing open
- **WHEN** Maria sends a response on an `APPROVED` case
- **THEN** the response is 409 problem-details

### Requirement: Portal screens
The portal (`apps/web`) SHALL provide a sign-in page listing seeded applicants, "My applications" with status pills and a "New application" action, a new-application form (product, amount, tenor, purpose, document uploads, three consents), and an application page with status, next action, documents, the open request form, and the offer and agreement. Amounts SHALL be shown in pesos and sent as centavos, using the shared design system.

#### Scenario: Apply from the portal
- **GIVEN** Maria is signed in to the portal
- **WHEN** she fills the form with ₱150,000.00, 24 months, uploads her ID and payslip, ticks all consents and submits
- **THEN** she lands on the application page showing "Approved, preparing your offer"

#### Scenario: Respond from the portal
- **GIVEN** Joel's case has an open request
- **WHEN** he opens it in the portal
- **THEN** he sees the requested items and can upload and send a response

#### Scenario: Sign-in hands off to the shared page
- **GIVEN** the shared sign-in page URL is configured
- **WHEN** a visitor opens the portal's `/login`
- **THEN** they are redirected to the shared sign-in page

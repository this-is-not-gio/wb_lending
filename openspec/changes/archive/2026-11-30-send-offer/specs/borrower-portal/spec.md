## MODIFIED Requirements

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

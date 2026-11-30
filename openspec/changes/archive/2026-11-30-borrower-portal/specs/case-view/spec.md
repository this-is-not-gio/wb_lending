## MODIFIED Requirements

### Requirement: Next action
The case page SHALL show a Next action card containing the actions the signed-in role can take on the case at its current status, using the existing review and booking actions. When the role has no action, the card SHALL say so and name who acts next. For a loan officer on a `REFERRED` or `INFO_REQUESTED` case, the card footer SHALL show Withdraw and Reassign buttons below the main actions. For a loan officer on an `INFO_REQUESTED` case, the card SHALL show a callout that the information request has been sent (requested items, sent time) and, below it, a "Borrower has complied" action. Sending a request SHALL NOT require a message or marking any item required. Hiding these controls is cosmetic; the API enforces them.

#### Scenario: Officer on a referred case
- **WHEN** a loan officer opens a `REFERRED` case
- **THEN** the Next action card contains Request information and Recommend decision, with Withdraw and Reassign in the footer

#### Scenario: Approver on a referred case
- **WHEN** an approver opens a `REFERRED` case
- **THEN** the Next action card says there is no action for their role and that a loan officer acts next

#### Scenario: Loan ops on a signed case
- **WHEN** loan operations opens a `SIGNED` case
- **THEN** the Next action card contains the prepare booking action

#### Scenario: Loan ops on an approved case
- **WHEN** loan operations opens an `APPROVED` or `OFFER_ACCEPTED` case
- **THEN** the Next action card has no booking action and says the borrower acts next (accept the offer, or sign the agreement)

#### Scenario: Send without a message
- **WHEN** an officer picks one item, leaves the message empty and sends
- **THEN** the request is sent, the modal closes and the card shows the sent callout

#### Scenario: Sent callout and compliance trigger
- **WHEN** a loan officer opens an `INFO_REQUESTED` case
- **THEN** the card shows a callout "Information request sent" with the items, and below it a "Borrower has complied" button, with Withdraw and Reassign in the footer

#### Scenario: Borrower has complied
- **WHEN** the officer presses "Borrower has complied"
- **THEN** the case returns to `REFERRED`, the callout disappears and the recommendation actions return

#### Scenario: Withdraw from the footer
- **WHEN** the officer presses Withdraw and confirms
- **THEN** the case becomes `WITHDRAWN` and the card says the case is closed

#### Scenario: Reassign from the footer
- **WHEN** the officer presses Reassign and picks another loan officer
- **THEN** the case shows that officer as assigned and the status is unchanged

#### Scenario: Other roles see no officer footer
- **WHEN** an approver opens an `INFO_REQUESTED` case
- **THEN** the card shows no Withdraw, Reassign or complied controls and says a loan officer acts next

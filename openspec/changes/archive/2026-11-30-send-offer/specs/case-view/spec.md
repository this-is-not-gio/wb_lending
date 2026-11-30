## ADDED Requirements

### Requirement: Offer step on the case page
For an `APPROVED` case an approver SHALL see a "Send offer to borrower" action in the Next action card, and every other role SHALL see that an approver acts next. For an `OFFER_SENT` or `OFFER_ACCEPTED` case every role SHALL see a held banner stating that the case is waiting for the borrower, what the borrower does next (accept or decline, or sign), and when the offer was sent, plus a link that opens the borrower portal for that case for demonstration. The page SHALL offer no staff button to accept, decline or sign. The API enforces who may send the offer; hiding the button is cosmetic.

#### Scenario: Approver sees Send offer
- **WHEN** Rina opens an `APPROVED` case
- **THEN** the Next action card shows "Send offer to borrower"

#### Scenario: Others see who acts next
- **WHEN** Paolo (loan officer) opens an `APPROVED` case
- **THEN** he sees "An approver acts next" and no send button

#### Scenario: Offer sent banner
- **WHEN** any staff role opens an `OFFER_SENT` case
- **THEN** the card shows "Offer sent, waiting for the borrower", the date it was sent, and a link to the borrower portal, and no accept, decline or sign button

#### Scenario: Offer accepted, waiting to sign
- **WHEN** any staff role opens an `OFFER_ACCEPTED` case
- **THEN** the card shows that the borrower accepted and must sign the agreement, and booking actions stay unavailable

#### Scenario: Offer send refused by the API
- **GIVEN** the case moved on before the click
- **WHEN** the approver clicks "Send offer to borrower"
- **THEN** a friendly message explains the case can no longer be sent and the page refreshes

## MODIFIED Requirements

### Requirement: Stage tracker
The case page SHALL show the lifecycle stages Submitted, Decision, Review, Approval, Offer, Booking, Pending checker and Disbursed, marking each as done, current, skipped or not reached from the case's status and history. `APPROVED`, `OFFER_SENT` and `OFFER_ACCEPTED` are at the Offer stage; `SIGNED` is at Booking. A declined case SHALL show the stages it reached followed by a Declined marker, and a case whose offer the borrower declined SHALL show every stage through Offer followed by an Offer declined marker.

#### Scenario: Referred case
- **WHEN** a `REFERRED` case renders
- **THEN** Submitted and Decision are done and Review is current

#### Scenario: Auto-approved case awaiting booking
- **WHEN** an auto-approved case in `APPROVED` renders
- **THEN** Review and Approval are shown as skipped and Offer is current

#### Scenario: Referred then approved case
- **WHEN** a case that was referred, recommended and approved is `APPROVED`
- **THEN** Review and Approval are done and Offer is current

#### Scenario: Offer held with the borrower
- **WHEN** a case in `OFFER_SENT` or `OFFER_ACCEPTED` renders
- **THEN** Offer is current and Booking is not reached

#### Scenario: Signed case awaiting booking
- **WHEN** a `SIGNED` case renders
- **THEN** Offer is done and Booking is current

#### Scenario: Declined case
- **WHEN** an auto-declined case renders
- **THEN** Submitted and Decision are done, followed by a Declined marker, and no later stages are shown

### Requirement: Next action
The case page SHALL show a Next action card containing the actions the signed-in role can take on the case at its current status, using the existing review, offer and booking actions. When the role has no action, the card SHALL say so and name who acts next. For a loan officer on a `REFERRED` or `INFO_REQUESTED` case, the card footer SHALL show Withdraw and Reassign buttons below the main actions. For a loan officer on an `INFO_REQUESTED` case, the card SHALL show a callout that the information request has been sent (requested items, sent time) and, below it, a "Borrower has complied" action. Sending a request SHALL NOT require a message or marking any item required. Hiding these controls is cosmetic; the API enforces them.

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
- **WHEN** loan operations opens an `APPROVED`, `OFFER_SENT` or `OFFER_ACCEPTED` case
- **THEN** the Next action card has no booking action and says who acts next: an approver (send the offer), or the borrower (accept the offer, or sign the agreement)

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

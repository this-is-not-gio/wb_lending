## ADDED Requirements

### Requirement: Send the offer
An approver SHALL send the offer on an `APPROVED` application. Sending SHALL move the case to `OFFER_SENT` and write a history row "Offer sent" with the approver as actor. Sending SHALL NOT change the approved terms. Sending on any other status SHALL be 409 and change nothing. Roles other than `APPROVER` SHALL be refused with 403, and the borrower SHALL NOT be able to send.

#### Scenario: Rina sends Maria's offer
- **GIVEN** Maria's case is auto-approved and `APPROVED`
- **WHEN** approver Rina Aquino sends the offer
- **THEN** the response is 200, the case is `OFFER_SENT`, and history shows "Offer sent" by Rina Aquino (`APPROVED` → `OFFER_SENT`)

#### Scenario: Send twice
- **WHEN** Rina sends the offer on a case that is already `OFFER_SENT`
- **THEN** the response is 409 problem-details and no second history row is written

#### Scenario: Wrong role
- **WHEN** loan officer Paolo Tan or loan operations Marco Bautista sends an offer
- **THEN** the response is 403 problem-details and the case stays `APPROVED`

#### Scenario: Not approved yet
- **WHEN** Rina sends the offer on a `PENDING_APPROVAL` case
- **THEN** the response is 409 problem-details

### Requirement: Offer held until the borrower acts
An application in `OFFER_SENT` or `OFFER_ACCEPTED` SHALL be held: no staff action, timer or job SHALL move it on, and there SHALL be no offer expiry. Only the borrower can move it, by accepting or declining from `OFFER_SENT` and by signing from `OFFER_ACCEPTED`. Loan operations SHALL NOT be able to prepare booking until the case is `SIGNED`.

#### Scenario: Held with no staff exit
- **GIVEN** Joel's case has been `OFFER_SENT` for 90 days
- **THEN** it is still `OFFER_SENT`, no SLA breach is recorded, and no staff role can accept, decline, sign or withdraw it

#### Scenario: Booking stays blocked
- **WHEN** Marco tries to prepare booking on an `OFFER_SENT` or `OFFER_ACCEPTED` case
- **THEN** the response is 409 problem-details

## MODIFIED Requirements

### Requirement: Offer terms
An application in `OFFER_SENT`, `OFFER_ACCEPTED` or `SIGNED` SHALL present an offer computed from the approved terms (approved amount and tenor, or the requested ones for auto-approval) and the approved grade's pricing: principal, tenor, monthly rate, fees, monthly installment, total repayable and first due date, all in integer centavos with the remainder on the last installment. The same figures SHALL appear in the agreement and in the booking request. An `APPROVED` application whose offer has not been sent SHALL NOT present an offer to the borrower.

#### Scenario: Maria's offer
- **GIVEN** Maria's case is auto-approved at 15000000 centavos, 24 months, grade A, and the offer has been sent
- **WHEN** she opens the offer
- **THEN** it shows principal 15000000, tenor 24, monthly rate 120 bps and integer-centavo installment and totals equal to those loan ops would book

#### Scenario: Counter-offer terms
- **GIVEN** Joel's case was approved at the counter-offer 12000000 centavos, 36 months, grade C, and the offer has been sent
- **WHEN** he opens the offer
- **THEN** it shows principal 12000000 and tenor 36, not the requested terms

#### Scenario: Offer not sent yet
- **GIVEN** Maria's case is `APPROVED` and the offer has not been sent
- **WHEN** she opens the application
- **THEN** she sees no offer figures and no accept or decline action

### Requirement: Accept or decline the offer
The borrower SHALL be able to accept an `OFFER_SENT` offer, moving the case to `OFFER_ACCEPTED`, or decline it with an optional reason, moving it to `OFFER_DECLINED` (terminal). Each SHALL write a history row with the borrower as actor. Accept or decline on any other status, including `APPROVED`, SHALL be 409 and change nothing. Staff SHALL NOT accept or decline on the borrower's behalf.

#### Scenario: Maria accepts
- **WHEN** Maria accepts her `OFFER_SENT` offer
- **THEN** the response is 200, the case is `OFFER_ACCEPTED`, and history shows "Offer accepted" by Maria Santos (`OFFER_SENT` → `OFFER_ACCEPTED`)

#### Scenario: Joel declines
- **WHEN** Joel declines with reason "Found a better rate"
- **THEN** the case is `OFFER_DECLINED` and loan ops cannot prepare booking for it

#### Scenario: Accept twice
- **WHEN** Maria accepts an offer that is already `OFFER_ACCEPTED`
- **THEN** the response is 409 problem-details

#### Scenario: Accept before the offer is sent
- **WHEN** Maria accepts a case that is still `APPROVED`
- **THEN** the response is 409 problem-details and the case stays `APPROVED`

#### Scenario: Staff tries to accept
- **WHEN** Marco Bautista calls accept on Maria's case
- **THEN** the response is 403 problem-details

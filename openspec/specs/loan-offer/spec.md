# loan-offer Specification

## Purpose

The step between approval and booking: the borrower reviews the approved terms, accepts or declines the offer, acknowledges the disclosure and e-signs the loan agreement through the simulated e-sign service.

## Requirements

### Requirement: Offer terms
An `APPROVED` application SHALL present an offer computed from the approved terms (approved amount and tenor, or the requested ones for auto-approval) and the approved grade's pricing: principal, tenor, monthly rate, fees, monthly installment, total repayable and first due date, all in integer centavos with the remainder on the last installment. The same figures SHALL appear in the agreement and in the booking request.

#### Scenario: Maria's offer
- **GIVEN** Maria's case is auto-approved at 15000000 centavos, 24 months, grade A
- **WHEN** she opens the offer
- **THEN** it shows principal 15000000, tenor 24, monthly rate 120 bps and integer-centavo installment and totals equal to those loan ops would book

#### Scenario: Counter-offer terms
- **GIVEN** Joel's case was approved at the counter-offer 12000000 centavos, 36 months, grade C
- **WHEN** he opens the offer
- **THEN** it shows principal 12000000 and tenor 36, not the requested terms

### Requirement: Accept or decline the offer
The borrower SHALL be able to accept an `APPROVED` offer, moving the case to `OFFER_ACCEPTED`, or decline it with an optional reason, moving it to `OFFER_DECLINED` (terminal). Each SHALL write a history row with the borrower as actor. Accept or decline on any other status SHALL be 409 and change nothing. Staff SHALL NOT accept or decline on the borrower's behalf.

#### Scenario: Maria accepts
- **WHEN** Maria accepts her `APPROVED` offer
- **THEN** the response is 200, the case is `OFFER_ACCEPTED`, and history shows "Offer accepted" by Maria Santos (`APPROVED` → `OFFER_ACCEPTED`)

#### Scenario: Joel declines
- **WHEN** Joel declines with reason "Found a better rate"
- **THEN** the case is `OFFER_DECLINED` and loan ops cannot prepare booking for it

#### Scenario: Accept twice
- **WHEN** Maria accepts an offer that is already `OFFER_ACCEPTED`
- **THEN** the response is 409 problem-details

#### Scenario: Staff tries to accept
- **WHEN** Marco Bautista calls accept on Maria's case
- **THEN** the response is 403 problem-details

### Requirement: Disclosure acknowledgement before signing
On an `OFFER_ACCEPTED` case the portal SHALL show the agreement (generated from the offer terms) and the disclosure statement. Signing SHALL require an explicit disclosure acknowledgement in the request; without it the system SHALL respond 422 and nothing changes.

#### Scenario: Sign without acknowledgement
- **WHEN** Maria signs with the disclosure acknowledgement false
- **THEN** the response is 422 and the case stays `OFFER_ACCEPTED`

### Requirement: E-sign the agreement
Signing SHALL call the simulated e-sign service with the agreement's content hash. On success the system SHALL store a signature certificate (envelope id, signer applicant id and name, signed time, agreement content hash, terms version, channel `PORTAL`), move the case to `SIGNED` and write history "Agreement signed". Certificates SHALL be append-only. Signing on any status other than `OFFER_ACCEPTED` SHALL be 409. The certificate SHALL be visible to the borrower and on the staff case page.

#### Scenario: Maria signs
- **GIVEN** Maria's case is `OFFER_ACCEPTED` and e-sign is `NORMAL`
- **WHEN** she acknowledges the disclosure and signs
- **THEN** the response is 200, the case is `SIGNED`, a certificate with an envelope id and the agreement hash is stored, and history shows `OFFER_ACCEPTED` → `SIGNED`

#### Scenario: Certificate cannot be changed
- **WHEN** an update or delete is attempted on a signature certificate row
- **THEN** the database rejects it

### Requirement: E-sign service outage
The e-sign service SHALL sit behind its own interface with a failure switch (`NORMAL`, `OUTAGE`, `TIMEOUT`) registered in the integrations console, and each call SHALL be written to the integration call log. On outage or timeout signing SHALL respond 503 problem-details "E-signature is unavailable. Please try again later.", the case SHALL stay `OFFER_ACCEPTED`, and no certificate SHALL be stored. Signing SHALL succeed once the switch is restored.

#### Scenario: Signing during an outage
- **GIVEN** the tenant administrator set e-sign to `OUTAGE`
- **WHEN** Maria signs
- **THEN** the response is 503, the case stays `OFFER_ACCEPTED`, and the call log has an e-sign row with outcome `OUTAGE`

#### Scenario: Retry after restore
- **GIVEN** the outage above and the switch restored to `NORMAL`
- **WHEN** Maria signs again
- **THEN** the case is `SIGNED`

### Requirement: Signing is idempotent
Signing SHALL require an `Idempotency-Key`. A repeat with the same key SHALL return the original result without a second e-sign call or certificate; a missing key SHALL be 400.

#### Scenario: Double-click sign
- **WHEN** Maria's sign request is sent twice with the same key
- **THEN** both responses are 200 with the same certificate and only one certificate and one e-sign call exist

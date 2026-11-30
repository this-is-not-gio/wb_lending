## ADDED Requirements

### Requirement: Committee threshold caps approver authority
No single approver SHALL approve an amount above ₱1,000,000.00, whatever their configured limit. Such an approval SHALL be refused with 403 problem-details `/problems/authority-breach`, reason `ABOVE_COMMITTEE_THRESHOLD` and hint "Route to credit committee.", and the case status SHALL be unchanged.

#### Scenario: Large limit still blocked
- **GIVEN** Rina Aquino's limit is raised to ₱5,000,000.00 and a ₱4,500,000.00 case is `PENDING_APPROVAL`
- **WHEN** Rina approves it
- **THEN** the response is 403 with reason `ABOVE_COMMITTEE_THRESHOLD` and the status stays `PENDING_APPROVAL`

## MODIFIED Requirements

### Requirement: Review trail is append-only and in history
Every recommendation, approver action and credit committee outcome SHALL be stored as a review action that cannot be changed or deleted, and each status change SHALL write one history row with the actor and from→to. A committee outcome is stored as an approval review action whose actor is the member whose vote resolved the case, with the outcome and a reference to the committee resolution.

#### Scenario: F2 history
- **WHEN** Paolo counter-offers and Rina approves Joel's case
- **THEN** history ends with "Recommended: COUNTER_OFFER" (Paolo Tan, `REFERRED`→`PENDING_APPROVAL`) and "Approved" (Rina Aquino, `PENDING_APPROVAL`→`APPROVED`), and `GET /applications/:id` lists both review actions

#### Scenario: Database rejects review edits
- **WHEN** an UPDATE or DELETE is run on the review action table
- **THEN** the database raises an append-only error


#### Scenario: Committee outcome in the review trail
- **WHEN** Maria Villareal's vote reaches the committee quorum
- **THEN** a review action of kind approval is stored with Maria as actor and outcome approved, and history ends with "Committee approved: quorum 2 reached" (Maria Villareal, `PENDING_COMMITTEE`→`APPROVED`)

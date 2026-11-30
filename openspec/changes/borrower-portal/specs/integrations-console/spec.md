## MODIFIED Requirements

### Requirement: Case page has no switches
The case page's Next action card SHALL NOT show any simulator switch. When a booking has failed as retryable, the card SHALL show "Core banking unavailable: retry when restored" (or "Disbursement unavailable: retry when restored", matching the stored error) next to the supervisor's retry action.

#### Scenario: Switches gone
- **WHEN** loan operations or the supervisor opens a case that is `SIGNED` or `PENDING_CHECKER`
- **THEN** no core banking or disbursement select is shown

#### Scenario: Retryable failure hint
- **GIVEN** a booking whose last error is "core banking unavailable"
- **WHEN** Ella opens the case
- **THEN** the card shows "Core banking unavailable: retry when restored" and the confirm action is still available

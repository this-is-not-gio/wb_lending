# Spec Delta

## ADDED Requirements

### Requirement: Restructure account
The core banking interface SHALL provide a restructure operation `{ accountNumber, restructureRef, schedule }` that replaces the account's remaining schedule. It SHALL be idempotent per `restructureRef`: a repeat returns the original confirmation and records one restructure. It SHALL obey the existing `NORMAL`, `OUTAGE` and `TIMEOUT` switch.

#### Scenario: Same restructure on repeat
- **WHEN** the simulator is asked twice to restructure with the same `restructureRef`
- **THEN** it returns the same confirmation both times and records one restructure

#### Scenario: Outage applies
- **GIVEN** core banking is in `OUTAGE` mode
- **WHEN** a restructure is requested
- **THEN** it fails as unavailable and records nothing

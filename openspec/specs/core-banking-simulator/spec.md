# core-banking-simulator Specification

## Purpose

Simulate core banking and disbursement behind their own interfaces with failure injection, so booking failures can be shown and tested without a real provider.

## Requirements

### Requirement: Simulated services behind interfaces
Core banking and disbursement SHALL each be reached only through its own interface and a simulator that never calls a real provider. Each simulator SHALL be idempotent per application (core) or per loan account (disbursement).

#### Scenario: Same account on repeat
- **WHEN** the core banking simulator is asked twice to open an account for the same application
- **THEN** it returns the same account number both times

#### Scenario: Same payout on repeat
- **WHEN** the disbursement simulator is asked twice to pay the same loan account
- **THEN** it returns the same reference and records one payout

### Requirement: Failure switches
Each simulator SHALL have modes `NORMAL`, `OUTAGE` and `TIMEOUT`, set from `CORE_BANKING_MODE` / `DISBURSEMENT_MODE` at start and changeable at runtime. `OUTAGE` SHALL fail at once; `TIMEOUT` SHALL be reported unavailable after the configured timeout.

#### Scenario: Timeout is bounded
- **GIVEN** `CORE_TIMEOUT_MS=300` and core banking in `TIMEOUT` mode
- **WHEN** an account is requested
- **THEN** it is reported unavailable between 300 and 800 ms

### Requirement: Switch endpoints
`GET` and `PUT /simulators/core-banking` and `/simulators/disbursement` SHALL read and set the mode for any signed-in staff member.

#### Scenario: Set outage
- **WHEN** a signed-in user sets core banking to `OUTAGE`
- **THEN** `GET /simulators/core-banking` returns `OUTAGE`

#### Scenario: Unknown mode
- **WHEN** a user sets disbursement to `BROKEN`
- **THEN** the response is 422 problem-details

#### Scenario: Not signed in
- **WHEN** a request without a token calls a switch endpoint
- **THEN** the response is 401 problem-details

# booking-workspace Specification

## Purpose

TBD - created by archiving change booking-workspace. Update Purpose after archive.

## Requirements

### Requirement: Booking checklist
Viewing a case SHALL include a booking checklist computed from the case's stored data: approved terms present, decision record stored, every document the product requires attached, and, while a booking waits for its checker, whether the viewer is a different user from the preparer. Each item SHALL have a label, a passed flag and a detail naming what is missing.

#### Scenario: Complete checklist
- **GIVEN** Maria Santos's case is auto-approved with a Government ID and a payslip attached
- **WHEN** Marco Bautista views the case
- **THEN** the checklist shows "Approved terms", "Decision record stored" and "Required documents attached" as passed and the case is ready to prepare

#### Scenario: Missing document named
- **GIVEN** an approved PL case with no payslip attached
- **WHEN** Marco views the case
- **THEN** "Required documents attached" is not passed and its detail names "Payslip (latest month)"

#### Scenario: Preparer sees the checker item
- **GIVEN** Marco prepared Maria's booking
- **WHEN** Marco views the case
- **THEN** "Checked by a different user" is not passed with detail "Prepared by Marco Bautista"
- **WHEN** Ella Reyes views the case
- **THEN** that item is passed

### Requirement: Booking workspace lists
Loan operations and the loan operations supervisor SHALL be able to list cases ready to book, bookings waiting for the checker, failed bookings, and disbursed loans, with counts and a reconciliation summary (bookings sent to core, accounts confirmed, open exceptions, duplicate accounts) computed from stored data. Other roles SHALL be refused.

#### Scenario: Cases in each list
- **GIVEN** one approved case, one prepared booking, one booking whose confirm failed, and one disbursed loan
- **WHEN** Marco requests the booking workspace
- **THEN** each case appears in exactly one list (ready to book, waiting for checker, exceptions, disbursed) and the counts match

#### Scenario: Confirm in flight
- **GIVEN** a booking whose confirm has started and has not failed
- **WHEN** Ella requests the booking workspace
- **THEN** the case is listed under waiting for checker, not exceptions

#### Scenario: Reconciliation
- **GIVEN** the cases above
- **WHEN** Ella requests the booking workspace
- **THEN** the reconciliation shows two bookings sent to core, one account confirmed, one open exception and zero duplicate accounts

#### Scenario: Other roles refused
- **WHEN** Paolo Tan or Rina Aquino requests the booking workspace
- **THEN** each gets 403 problem-details

### Requirement: Booking screen
The backoffice SHALL have a booking screen for loan operations and the supervisor showing count tiles, a "Ready to book" table and a "Waiting for checker" table. Selecting a row SHALL show a case summary (reference, applicant, product, approved amount and tenor, grade, decision outcome and score, link to the case), the pre-booking checklist and the booking actions.

#### Scenario: Loan ops selects a case
- **WHEN** Marco opens the booking screen and selects Maria's row
- **THEN** the screen shows her case summary with ₱150,000.00 / 24 months and grade A, a link to her case, the checklist, and an enabled "Prepare booking" action

#### Scenario: Checklist blocks prepare
- **WHEN** Marco selects a case whose checklist has a failed item
- **THEN** "Prepare booking" is disabled and the failed item is shown

#### Scenario: Supervisor checks from the workspace
- **WHEN** Ella opens the booking screen
- **THEN** the waiting booking is selected and she can confirm or reject it there

#### Scenario: Nothing to book
- **WHEN** there are no approved or pending cases
- **THEN** the tables show "Nothing ready to book" and "Nothing waiting for a check", and the detail asks to pick a case

### Requirement: Booking exceptions screen
The backoffice SHALL list failed bookings with the error, when it failed and a link to the case, let the supervisor retry from the list, and show the reconciliation summary.

#### Scenario: Retry from exceptions
- **GIVEN** Maria's confirm failed during a core banking outage and the switch is back to `NORMAL`
- **WHEN** Ella retries from the exceptions screen
- **THEN** the booking completes, the case leaves the exceptions list and appears under disbursements, with one loan account

#### Scenario: No exceptions
- **WHEN** no booking has failed
- **THEN** the screen says no exceptions and every booking reconciled with core

### Requirement: Disbursements screen
The backoffice SHALL list disbursed loans with borrower, loan account number, amount, disbursement reference and release time, each linking to its case.

#### Scenario: Disbursed loan listed
- **GIVEN** Maria's loan is booked and disbursed
- **WHEN** Marco opens Disbursements
- **THEN** her row shows the loan account number and links to her case

### Requirement: Closing and booking navigation
The sidebar SHALL show a "Closing and booking" group with Booking, Booking exceptions and Disbursements for loan operations and the supervisor only.

#### Scenario: Group by role
- **WHEN** Marco or Ella signs in
- **THEN** the sidebar shows the three entries
- **WHEN** Paolo or Rina signs in
- **THEN** the group is not shown

# collection-contacts Specification

## Purpose

Let collections staff open a delinquent loan, see its schedule and contact history, and log calls and SMS. The backend enforces the contact hours and the daily contact limit (LND-CLX-004, LND-CLX-007, CMP-009).

## Requirements

### Requirement: Loan collection view
`GET /collections/accounts/:id` SHALL return, for a booked loan account:
- loan account id, account number and borrower name
- DPD, bucket, overdue amount (centavos), outstanding principal (centavos) and next action, computed by the same rules as the collector queue as of the business date
- the installments (number, due date, total, paid), ordered by number
- every collection activity on the loan (time, channel, outcome, summary, automated, actor name or null), newest first
- the contact rules: `allowedNow`, `blockedReason` (`CONTACT_HOURS`, `CONTACT_LIMIT`, `NOT_DELINQUENT` or null), `contactsToday`, `dailyLimit` (3), and the window `08:00`–`20:00` Asia/Manila

A loan with DPD 0 is still returned, with bucket and next action null. An unknown id gives 404 with a problem-details body. Only the `COLLECTIONS` role may call this endpoint; every other role gets 403.

#### Scenario: View shows the seeded loan
- **GIVEN** the seeded data on the seed date
- **WHEN** Jun Ramos opens Teresa Villanueva's loan
- **THEN** the view shows LN-90001 at 34 DPD in bucket `31-60`, its installments with the first one paid, and the automated SMS reminder in the history

#### Scenario: Current loan viewed
- **GIVEN** a booked loan with nothing due
- **WHEN** Jun Ramos opens it
- **THEN** the view shows DPD 0, bucket and next action null, and `blockedReason` `NOT_DELINQUENT`

#### Scenario: Unknown loan
- **WHEN** Jun Ramos requests a loan id that does not exist
- **THEN** the response is 404 with an RFC 9457 problem-details body

#### Scenario: Other roles refused
- **WHEN** a loan officer or an approver calls `GET /collections/accounts/:id`
- **THEN** the response is 403

### Requirement: Log a contact
`POST /collections/accounts/:id/contacts` SHALL accept `{ channel, outcome, note? }` and append one `collection_activity` row:
- `occurred_at` is the business clock's current time
- `actor_id` is the signed-in staff member
- `automated` is false
- the summary is built from the channel, the outcome and the note

The allowed outcomes are:
- for `CALL`: `SPOKE`, `NO_ANSWER`, `WRONG_NUMBER` and `REFUSED`
- for `SMS`: `SMS_SENT`

The note is optional, at most 500 characters. Any other channel, an outcome that does not match the channel, or a note that is too long is rejected with 400 and a problem-details body. The response is 201 with the stored contact. Only the `COLLECTIONS` role may log a contact; every other role gets 403. Contacts are append-only: nothing can change or delete them.

#### Scenario: Call logged
- **GIVEN** the clock is 10:00 Manila on the seed date
- **WHEN** Jun Ramos logs a `CALL` with outcome `SPOKE` and note "Will pay Friday" on Teresa's loan
- **THEN** the response is 201, and the loan view shows that call first in the history, with Jun Ramos as actor and not automated

#### Scenario: Outcome must match channel
- **WHEN** Jun Ramos logs an `SMS` with outcome `SPOKE`
- **THEN** the response is 400 with a problem-details body, and nothing is stored

#### Scenario: Invalid channel or note refused
- **WHEN** Jun Ramos logs a contact with channel `VISIT`, or with a note of 501 characters
- **THEN** each response is 400 with a problem-details body, and nothing is stored

#### Scenario: Other roles refused
- **WHEN** a loan officer logs a contact
- **THEN** the response is 403 and nothing is stored

#### Scenario: Contacts are append-only
- **WHEN** a stored `collection_activity` row is updated or deleted directly in the database
- **THEN** the database refuses the change

### Requirement: Contact hours
The system SHALL refuse a contact when the business clock's time in Asia/Manila is before 08:00 or at or after 20:00. The refusal is 422 with problem type `/problems/contact-hours`, and nothing is stored.

#### Scenario: Window edges
- **WHEN** Jun Ramos logs a contact on Teresa's loan at 08:00, 19:59, 07:59 and 20:00 Manila (each on a delinquent loan with no contact that day)
- **THEN** 08:00 and 19:59 are accepted, and 07:59 and 20:00 are refused with `/problems/contact-hours`

#### Scenario: Off-hours shown in the view
- **GIVEN** the clock is 21:15 Manila
- **WHEN** the loan view is requested
- **THEN** `allowedNow` is false and `blockedReason` is `CONTACT_HOURS`

### Requirement: Daily contact limit
The system SHALL allow at most 3 contacts per loan per Manila business date, counting every `collection_activity` row on that loan whose `occurred_at` falls on that date, automated reminders included. The 4th is refused with 422 and problem type `/problems/contact-limit`, and nothing is stored. The count starts again on the next business date.

#### Scenario: Fourth contact refused
- **GIVEN** Edwin Salazar's loan has 3 contacts on the seed date
- **WHEN** Jun Ramos logs another contact on it that day at 15:00 Manila
- **THEN** the response is 422 with `/problems/contact-limit`, and the history still has 3 contacts for that day

#### Scenario: Limit resets next day
- **GIVEN** Edwin Salazar's loan has 3 contacts on the seed date
- **WHEN** the clock is set to 09:00 Manila the next day and Jun Ramos logs a contact
- **THEN** the response is 201

#### Scenario: Automated reminders count
- **GIVEN** a loan with 1 automated reminder and 2 manual contacts on the business date
- **WHEN** Jun Ramos logs another contact that day
- **THEN** the response is 422 with `/problems/contact-limit`

### Requirement: Only delinquent loans are contacted
The system SHALL refuse a contact on a loan with DPD 0 with 422 and problem type `/problems/not-delinquent`. A contact on an unknown loan gives 404. In both cases nothing is stored.

#### Scenario: Current loan refused
- **GIVEN** a booked loan with nothing due
- **WHEN** Jun Ramos logs a contact on it during contact hours
- **THEN** the response is 422 with `/problems/not-delinquent`

### Requirement: Loan collection screen
The backoffice SHALL:
- link each collector queue row to `/collections/[loanId]`
- show on that page:
  - a header with borrower, account, DPD, bucket, overdue, outstanding and next action
  - the schedule table
  - the contact history
  - a "Log contact" form (channel, outcome filtered by channel, note)
  - a contact-rules panel with the window, `contactsToday` / `dailyLimit` and, when blocked, a plain-language reason

When `allowedNow` is false, the form is disabled. This is cosmetic only, because the backend enforces the rules. A refusal returned by the API on submit is shown as an inline error.

#### Scenario: Blocked reason shown
- **GIVEN** the loan view reports `blockedReason` `CONTACT_LIMIT`
- **WHEN** the page renders
- **THEN** the rules panel shows "Daily limit reached (3 of 3)" and the Log contact button is disabled

#### Scenario: Queue links to the loan
- **WHEN** the collector queue renders Teresa Villanueva's row
- **THEN** it links to `/collections/<Teresa's loan id>`

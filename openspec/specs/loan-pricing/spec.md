# loan-pricing Specification

## Purpose

Price an approved loan and produce an exact repayment schedule in integer centavos.

## Requirements

### Requirement: Rate and fee by grade
The system SHALL apply a flat monthly add-on rate by grade: A 1.2%, B 1.4%, C 1.6%, D 1.8%, E 2.0%. Total interest SHALL be principal × rate × tenor, rounded half-up to the centavo. The processing fee SHALL be 2% of principal, rounded half-up. All inputs and outputs SHALL be integer centavos; non-integer or unsafe-integer money input SHALL be rejected.

#### Scenario: F1 pricing
- **WHEN** principal 15000000 (₱150,000.00), tenor 24, grade A is priced
- **THEN** total interest is 4320000, processing fee is 300000, monthly installment is 805000

#### Scenario: Fractional money rejected
- **WHEN** a principal of 15000000.5 is priced
- **THEN** pricing fails with a validation error

### Requirement: Exact schedule with remainder on last installment
The schedule SHALL have one installment per month of tenor. Each installment's principal and interest parts SHALL be the floor of the even split; the remainder of each SHALL be added to the last installment. The sum of installment totals SHALL equal principal + total interest exactly, and the sums of the parts SHALL equal principal and total interest exactly. Due dates SHALL be monthly from the first due date given.

#### Scenario: F2 counter-offer schedule
- **WHEN** principal 12000000 (₱120,000.00), tenor 36, grade C is scheduled
- **THEN** total interest is 6912000, installments 1–35 are 525333 each, installment 36 is 525345, and the total is 18912000

#### Scenario: Totals always reconcile
- **WHEN** any valid principal (₱20,000–₱500,000), tenor (6–36) and grade are scheduled
- **THEN** the sum of installments equals principal + interest and no installment is negative

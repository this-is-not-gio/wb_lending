# policy-configuration Specification

## Purpose

TBD - created by archiving change product-and-policy-configuration. Update Purpose after archive.

## Requirements

### Requirement: Rule-set versions
The system SHALL keep policy rule sets as versions with status `DRAFT`, `IN_REVIEW`, `PUBLISHED` or `DISCARDED`; a published version is immutable and never removed. A version holds minimum age, maximum age, DTI cap (basis points), income-mismatch threshold (percent), the DTI proxy grade, and an active flag for each referral rule (`dti`, `mismatch`, `thin`, `limit`). Knockout rules (`age`, `sanctions`, `default`) SHALL always be active and cannot be switched off. The seeded rule set is `v4` with ages 21–65, DTI cap 4000 bp, mismatch 15%, proxy grade C, all referral rules active. Several rule-set versions MAY be published at once, since different products may use different versions; at most one draft or in-review version exists at a time.

#### Scenario: Seeded rule set
- **WHEN** a configuration user requests `GET /config/rule-sets`
- **THEN** `v4` is listed as `PUBLISHED` with the seeded thresholds and all referral rules active

#### Scenario: Knockouts cannot be disabled
- **WHEN** a rule-set draft tries to switch off the `sanctions` rule
- **THEN** the system responds 422 and the draft is unchanged

### Requirement: Draft and publish a rule set
A configuration user SHALL create a rule-set draft (next version, prefilled from the latest published), edit thresholds and referral toggles, discard it, or submit it. A different configuration user SHALL approve and publish or return it; the author SHALL NOT approve their own. Validation (422 naming the field): ages are whole numbers with 18 ≤ min < max ≤ 100; DTI cap between 1 and 10000 bp; mismatch between 1 and 100. Publishing a rule set SHALL NOT change any product: products keep the rule set their published version names.

#### Scenario: Publish a new rule set without affecting products
- **GIVEN** Celia Ortiz submitted rule set `v5` with DTI cap 3500
- **WHEN** Leo Santiago approves it
- **THEN** `v5` is `PUBLISHED`, and PL's published version still uses `v4`

#### Scenario: Author cannot approve own rule set
- **GIVEN** Celia Ortiz submitted rule set `v5`
- **WHEN** Celia Ortiz tries to approve it
- **THEN** the system responds 403

#### Scenario: Invalid ages
- **WHEN** a rule-set draft sets minimum age 70 and maximum age 65
- **THEN** the system responds 422 naming the age range

### Requirement: Adopting a rule set in a product
A product SHALL adopt a rule set only through a product draft that references it and is published under maker-checker. Published rule sets stay available so any product version can keep referencing the one it was published with.

#### Scenario: Published rule set cannot be changed
- **GIVEN** rule set `v4` is published and used by PL `v6`
- **WHEN** a configuration user tries to edit or discard `v4`
- **THEN** the system responds 409 and `v4` is unchanged

#### Scenario: Product adopts v5
- **GIVEN** rule set `v5` is published
- **WHEN** Leo Santiago drafts PL `v7` with rule set `v5` and Celia Ortiz publishes it
- **THEN** new PL applications are decided with rule set `v5`, and decision records show rule set `v5`

### Requirement: Policy access and audit
Only `TENANT_ADMIN` and `CREDIT_RISK` SHALL change rule sets; `COMPLIANCE` SHALL read them; other roles SHALL get 403. Every rule-set create, edit, submit, return, discard and publish SHALL write an append-only audit row (actor, role, action, target `rule set vN`, from → to, timestamp) in the same transaction.

#### Scenario: Approver refused
- **WHEN** Rina Aquino (approver) requests `GET /config/rule-sets`
- **THEN** the system responds 403

#### Scenario: Submit is audited
- **WHEN** Celia Ortiz submits rule set `v5`
- **THEN** the audit log has a row by Celia Ortiz, target `rule set v5`, from `DRAFT` to `IN_REVIEW`

### Requirement: Policies screen
The backoffice SHALL show a Policies page listing rule-set versions (version, status, author, reviewer, published date, products using it) and a detail view showing each rule with its type (Knockout / Referral), condition and active state. Configuration users can create and edit a draft (thresholds and referral toggles; knockout toggles shown locked), submit, approve and publish, or return. Own-submission approval is disabled with the reason.

#### Scenario: Knockout locked on screen
- **WHEN** a configuration user edits a rule-set draft
- **THEN** the sanctions, default and age rules show as Knockout with a locked toggle, and the DTI rule shows an editable threshold

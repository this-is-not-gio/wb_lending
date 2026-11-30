## ADDED Requirements

### Requirement: Offer and signing statuses in the list
Staff SHALL be able to filter the application list by `OFFER_ACCEPTED`, `OFFER_DECLINED` and `SIGNED` in addition to the existing statuses, and each SHALL show as its own status badge on the work queue and case page.

#### Scenario: Signed filter
- **GIVEN** Maria Santos's case is `SIGNED` and Joel Reyes's case is `APPROVED`
- **WHEN** a signed-in user lists with status filter `SIGNED`
- **THEN** the list contains Maria's case and not Joel's

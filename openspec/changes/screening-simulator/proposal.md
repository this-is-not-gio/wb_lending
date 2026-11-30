## Why
`CLAUDE.md` lists KYC/AML among the simulated external services that each live behind their own interface with a failure-injection switch (ADR-0001 R6). Today sanctions screening is not a service at all: the decision engine reads `applicant.sanctionsMatch` straight from the database row, so there is nothing to switch off and no fallback to show. A reviewer checking the non-negotiable list will find three of the four services with a switch and this one without. This change adds an `AmlScreening` port with a simulator (reads the same seeded flag), the same `NORMAL | OUTAGE | TIMEOUT` modes, and a fallback that is safe for a bank: when screening is unavailable the case is **referred** ("AML screening unavailable") and is **never auto-approved**. Referral alone is not enough: the prototype's integrations screen lists the AML fallback as **"Hold case"**, so a case referred for an unavailable screen stays on hold, and approval is refused in the backend, until a reviewer re-runs the screen, records a manual clearance, or declines. PRD CMP-005 also requires screening before disbursement, and IH-003 asks for retries and circuit breakers. It is registered in the integrations console from `integrations-console` so it can be staged from the same screen (PRD IH-007, IH-003; sanctions knockout LND-DEC).

e-sign has no stage in the MVP (there is no offer step), so it stays with the on-hold `borrower-offer` slice (C3) and is not part of this change.

Part of the epic `docs/epics/tenant-admin.md` (slice T1b). Depends on `integrations-console` (T1).

## What Changes
- **Port and simulator:** `AmlScreening.screen(applicantId)` returns `{ match: boolean }` or fails as unavailable. `ScreeningSimulator` reads the seeded sanctions flag, never contacts a real provider, and has modes `NORMAL`, `OUTAGE`, `TIMEOUT` (start-up from `AML_SCREENING_MODE`, timeout from `SCREENING_TIMEOUT_MS`).
- **Decision uses the service:** before deciding, the system screens the applicant (outside any DB transaction, in parallel with the bureau call). The result is stored in the decision input snapshot. A match still declines with `KO_SANCTIONS`.
- **Safe fallback:** when screening is unavailable and no other knockout fails, the outcome is `REFER` with new reason `AML_UNAVAILABLE` ("AML screening unavailable: routed to manual review"). A would-be auto-approval becomes a referral. A decline for another knockout or for a score below the cut-off stays a decline.
- **Console integration:** `GET/PUT /simulators/aml-screening` (tenant administrator only, audited), a fourth row in `GET /admin/integrations`, and screening calls in the integration call log.
- **Hold until screened:** approval (approver and credit committee) is refused with `SCREENING_REQUIRED` while the latest screen of the case is unavailable, and with `SANCTIONS_MATCH` while it is a match. Every screen is stored in a new append-only `screening_check` table.
- **Reviewer choices on a held case:** loan officers and approvers can **re-run screening**, **record a manual clearance** (a required note; the person who clears cannot approve the case), or **decline**. A match on re-screen blocks approval and the reviewer declines (escalation to Compliance comes from `compliance-escalation`). Re-screening never changes the case status or the decision record.
- **Screening before disbursement (CMP-005):** every booking confirm screens again before the account is opened. Unavailable: 503, the case goes to booking exceptions and is retried with a new key once restored. Match: 422, no money moves.
- **Retry and circuit breaker (IH-003):** 3 s timeout, 2 retries with backoff, breaker opens after 5 failures in a row for 60 s; restoring the mode resets it.
- **Degraded-service banner:** `GET /integrations/status` (any signed-in staff member) lists services that are not Normal; the backoffice shows a banner on every page.
- **After restore:** an "Awaiting AML screening" filter on the referral queue and a count on the Integrations row.
- **Case page:** the Checks table shows sanctions screening as "Unavailable" for such a case, and the banner lists "AML screening unavailable".

## Capabilities
### New Capabilities
- `aml-screening-simulator`: the port, the simulator and its modes, the admin switch, and the console and call-log integration.

### Modified Capabilities
- `credit-decision`: a screening outage routes to manual review and never approves.
- `referral-review`: approval requires a completed screen; re-run screening and manual clearance on a held case.
- `loan-booking`: screening before disbursement.
- `case-view`: evidence cards show an unavailable screening result; hold banner and reviewer actions.

## Impact
- `packages/contracts`: `AmlScreening` port, `ScreeningResult`; reuses `ServiceUnavailableError` and its `kind` from `integrations-console`.
- `packages/base`: new `screening/` folder (simulator, `fetchScreeningResult`, controller, token `AML_SCREENING`); `decisioning/engine` (`DecisionInput.screening`, rule, reason code); `DecisioningService`; admin registry descriptor; `screening_check` entity and migration `1765900000000-ScreeningCheck`; `review.service` and `committee.service` (approval gate); `booking.service` (pre-disbursement screen); `GET /integrations/status`.
- `apps/api/test`: new `aml-screening.spec.ts`; engine unit tests; existing decisioning fixtures keep passing because `screening` is optional (absent means OK).
- `apps/backoffice`: `lib/decision.ts` (label, unavailable state, reason text), the Checks table and outcome banner, the hold banner with Re-run / Manual clearance actions, a shell-wide degraded-service banner, the referral queue filter. No new screen.
- **Out of scope:** real KYC, ID verification, PEP lists, ongoing monitoring, escalation to Compliance on a re-screen match (`compliance-escalation`), manual clearance at the booking stage (booking waits and retries), eKYC / fraud / OCR adapters (their fallbacks are recorded as assumptions), a secondary screening provider, e-sign (C3), changing the rule-set version (outcomes with a healthy screen are identical), alerts outside the app (email, SMS).

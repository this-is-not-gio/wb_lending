# WhiteBank Lending MVP — Project Context

Sources: PRD v0.1 draft (25 Nov 2026, claude.ai artifact) + "AI'm Ready Product Engineer Challenge Mechanics" guide.
Missing: **WhiteBank participant guide (sets the reference stack)** and **prototype**. Stack choices are TBD until those arrive.

## Reference stack (participant guide / "Workflow Port Kit")
- **API:** Node 22, NestJS 11, TypeScript 5, TypeORM 0.3 on PostgreSQL 15+, class-validator DTOs, Swagger, @nestjs/throttler, decimal.js (intermediate math only; stored as integer centavos per ADR-0001 R1), RFC 9457 errors. Tests: Jest.
- **Web:** Next.js 16, React 19, TS, Tailwind 4, shadcn/ui (Radix), react-hook-form + Zod. Tests: Vitest, ESLint 9.
- **Tooling:** pnpm 9 workspaces, Turborepo, GitHub Actions, OpenSpec, Claude Code.
- **MVP scope decision:** build only `apps/api` + `apps/backoffice` (staff console). `apps/web` (borrower) and `apps/admin` are deferred — no borrower app in scope; borrower accept/sign is a simulated endpoint.

## The challenge
Ship in one weekend a web-only MVP that takes a **personal loan from application → automated decision → manual review/approval → booking**.
- Deadline: **Tue 1 Dec 2026, 12:00 noon** (submission form). Demo Day: 11 Dec 2026 onsite (20 min, tech defense).
- Claude is the only permitted AI tool. Keep evidence of how AI output was verified.
- Synthetic data only. All external services simulated in-app (no real provider APIs, no sandboxes).
- Deploy to the provided dev environment; code on GitHub.

## Deliverables
1. Working app (deployed) + GitHub repo with tests, seeded users/applicants.
2. Design notes, 4–6 pages: problem/scope/deferrals, referred-loan journey w/ acceptance criteria, system diagram, lifecycle state diagram, security boundaries, 3 technical decisions, limitations.
3. AI-assisted dev evidence: 1 workflow diagram + ≤500 words (context given, one reviewed AI output, verification, a correction/rejection, what's AI vs. owned).
4. Video ≤10 min: F1 auto-approve → booking; F2 referred → approval → booking; one failure/safe-retry; decision record, loan account, case history.

## Scoring (submitted work, 50 pts)
Working app & UX 15 · Engineering correctness & tests 15 · Technical design 7 · Product understanding 5 · AI controls 5 · Submission quality 3.

## Required capabilities (acceptance checklist)
**Roles / SoD**
- [x] Seeded demo sign-in for ≥3 roles: loan officer, approver, loan operations.
- [x] Backend-enforced permissions (officer can't approve, approver can't book; can't view/act outside role).
- [x] Maker-checker: preparer of an override or booking cannot approve it.

**Application**
- [x] Officer creates application for a seeded applicant against seeded personal-loan product (amount + tenor limits).
- [x] Reject out-of-limit amount/tenor and incomplete applications (backend).
- [x] Persisted; consistent after refresh.

**Automated decision**
- [x] Deterministic knockout rules first (age, sanctions flag, existing default); DTI cap is a referral trigger (rule set v4).
- [x] Simple scorecard on simulated bureau data → bands: auto-approve / refer / auto-decline.
- [x] Readable reason codes on every decline & referral.
- [x] Immutable decision record: inputs snapshot, rule-set + scorecard version, outcome → reproducible.

**Referral review**
- [x] Case view: applicant data, rule results, score, reason codes, referral trigger.
- [x] Officer recommends approve / decline / counter-offer.
- [x] Approver acts within configured authority limit; above limit → blocked/escalated.
- [x] Recommendation differing from automated outcome requires recorded reason.

**Booking**
- [x] Loan ops books approved loan into simulated core → loan account + repayment schedule (+ disbursement record).
- [x] Exact money (integer centavos); schedule total == principal + interest; rounding rule documented.
- [x] Idempotent booking/disbursement (no duplicate accounts/disbursements); concurrency limits documented.
- [x] Case status, decision record, loan account, schedule, disbursement all agree; activity history (who/what/when) for every state change.

**Failure + tests**
- [x] ≥1 failure case (e.g., bureau outage → manual review, not decline; failed booking retried safely). Bureau outage/timeout → refer and failed-booking safe retry are both done.
- [x] Each simulated service behind its own interface with failure injection (outage/timeout).
- [x] Automated tests: happy path, approve/refer/decline, out-of-limit, unauthorized, authority breach, duplicate booking/safe retry.

## Reference data from PRD
- F1: Maria Santos, ₱150,000, rules pass, score 742 (A) → auto-approve → loan ops (Marco Bautista) books w/ maker-checker.
- F2: Joel Reyes, ₱200,000, thin bureau file → refer; score 612 (C); officer Paolo Tan recommends counter-offer ₱120,000 / 36 mo w/ reason code; approver Rina Aquino approves within ₱1,000,000 authority; loan ops books.
- Pipeline: data gathering → hard policy rules (always first, not overridable) → score → per-product bands (thresholds, max auto-approve amount) → outcome.
- Referral triggers (LND-DEC-006): grey-zone score, amount above auto-approve limit, policy exception, fraud/identity flag, thin file/no bureau hit, income mismatch, related party, missing data.
- Out of scope for MVP: borrower app, real e-sign flow, multi-tenancy, OCR, ML model, mobile.
- **Collections (flow F7) added to scope 2026-11-29:** see `docs/epics/collections.md` (LND-CLX-001…005, 007, 008; agency CLX-006 is Phase 2).

## From the prototype (reference only — build our own)
**Seeded staff:** Paolo Tan (loan officer), Rina Aquino (approver, authority ₱1,000,000, grades A–C only), Marco Bautista (loan ops, booking maker), Ella Reyes (ops supervisor, booking checker). Others (branch, risk, compliance, admin, collections) are out of MVP scope.

**Product PL (Personal loan):** ₱20,000–₱500,000, tenor 6–36 months, auto-approve limit ₱300,000, core product CORE-PL-01, config version v6.

**Lifecycle stages:** Submitted → Checks → Review → Approval → Offer → Documentation → Booking → (Pending checker) → Disbursed. Side exits: Declined, Withdrawn, Info requested.

**Policy rules (rule set v4):**
| id | rule | type |
|---|---|---|
| age | Age 21–65 | Knockout |
| sanctions | No sanctions/watchlist match | Knockout |
| default | No existing default | Knockout |
| dti | DTI ≤ 40% | Referral trigger |
| mismatch | Declared vs verified income within 15% | Referral trigger |
| thin | Bureau file sufficient (Full file) | Referral trigger |
| limit | Amount ≤ product auto-approve limit | Referral trigger |

**Scorecard (PL-Score 3.2, clamp 450–820):** base 560; +11 × min(years as customer, 8); bureau Full +45 / Thin +5 / none −10; DTI <25% +45, <35% +25, <45% 0, else −35; stable inflow +30; recent missed payment −40.
Grades: A ≥740, B ≥700, C ≥600, D ≥560, else E. PD = max(0.6, round((900−score)/9)/10)%.
**Bands:** score <600 → decline; 600–699 → refer (grey zone); ≥700 → approve if no triggers.
**Order:** knockout → decline; else score < decline band → decline; else any trigger → refer; else approve.
**Bureau outage:** any non-knockout case → refer with "Credit bureau unavailable: routed to manual review" (our failure case).

**Pricing:** PL monthly = amount × (1/tenor + r), flat monthly add-on rate by grade: A 1.2%, B 1.4%, C 1.6%, D 1.8%, E 2.0%. Processing fee 2% (shown on disclosure). Prototype uses floats; **we must use centavos + documented rounding**.

**Decision record fields:** decision_id (DR-<app>-01), outcome, score, grade, probability_of_default, rule_set, model, config_version, + rule results, reasons, trigger, inputs snapshot.

**Approver UI:** Approve / Confirm decline / Return to analyst; above authority or grade D/E → blocked, "route to credit committee". Booking → "Pending checker" → supervisor checks; "retry-book" action exists for failed booking.

**Seeded applications:** F1 Maria Santos PL ₱150,000 / 24 mo, score 742 A, approved. F2 Joel Reyes ₱200,000, thin file, score 612 C, refer; AI rec ₱100,000/36; officer counter-offer ₱120,000/36. Also: sanctions-knockout decline, DTI-above-cap refer (668 C), grey-zone refer (684 C), above-auto-limit refer (705 B, ₱400k).

## Assumptions (to record in design notes)
- **Collections DPD (C1):** days past due is computed in-app from the installment schedule plus `installment.paid_centavos`, as of a business date in Asia/Manila. This stands in for core banking's 02:00 delinquency feed (LND-CLX-001). Buckets are 1–30/31–60/61–90/90+, and the strategy table is fixed in code (LND-CLX-002).
- **Business clock:** `GET/PUT /simulators/clock` is tenant-administrator only (Leo) and each change writes an `admin_audit` row (target `clock`, value the ISO date-time or `REAL`); it is the fifth descriptor on the Integrations console (category "Time", fallback "Use real time"). It is a demo time control, not an external-service port, so the failure-switch rule (ADR-0001 R6) does not apply. The override lives in memory and resets when the API restarts.
- **Collections seed:** the four F7 delinquent loans (LN-90001..4) get due dates relative to the day the seed runs. DPD then drifts by one day per real day, so reseed or set the clock before a demo. Automated SMS reminders are seeded records; nothing is sent (LND-CLX-003).
- **Collection contact rules (C2):** a manual contact is allowed from 08:00 up to but not including 20:00 Asia/Manila, by the business clock (half-open window). At most 3 contacts per loan per Manila business date, and automated reminders count toward that limit (CMP-009 limits what the borrower receives, whatever its source). A loan with DPD 0 cannot be contacted. A refused contact is not stored. The checks run in the order not-delinquent, hours, limit. The window and limit are constants, not configurable.
- **Edwin's seeded contacts (C2):** Edwin Salazar (LN-90002) gets three manual contacts dated on the seed date (09:00, 10:00 and 11:00 Manila) so a 4th that day shows the limit. Like the C1 seed, they are tied to the date the seed ran, so on another day they no longer count. Set the clock to the seed date or reseed before a demo.
- Scorecard = deterministic points table (cold-start, LND-AIS-004), not ML. "AI score" in PRD → simulated.
- Borrower accept/e-sign is a simulated event (button/endpoint) since there's no borrower app.
- Interest: flat-rate or amortized (decide + document); centavo rounding remainder applied to last installment.
- Maker-checker on booking: **decided** — Marco Bautista (loan ops) prepares, Ella Reyes (ops supervisor) checks; same person can never do both (per prototype).
- All four staff roles can view all applications; actions are role-restricted.
- **F1 score = 746, not 742** (accepted 2026-11-28). The PRD's PL-Score 3.2 table cannot produce 742; F1 inputs (6 yrs, FULL file, DTI <25%, stable inflow) give 746 / A, same outcome.
- **DTI uses the grade-C installment** (computed before the grade is known), in whole basis points rounded down; thresholds are strict (exactly 40.00% does not refer).
- **Rounding rule:** total interest and processing fee are rounded half-up to the centavo; each installment's principal and interest are floored and the remainders go on the last installment, so the schedule total equals principal + interest exactly.
- **Income edge cases:** verified income ≤ 0 → DTI null, `REF_DTI` fires (DTI factor −35); declared income ≤ 0 → `REF_INCOME_MISMATCH` fires. A malformed date of birth throws (no silent decline).
- **Bureau outage** produces no score, lists other fired referral triggers alongside BUREAU_UNAVAILABLE; non-knockout cases refer with BUREAU_UNAVAILABLE.
- Local DB: Docker is not installed on the dev machine, so `pnpm db:local` runs embedded Postgres 16 (same port/URLs); `docker-compose.yml` stays for machines with Docker.
- Applicant list endpoint returns only id + name; full applicant facts are internal to decisioning.
- **Documents (application-documents):** product PL lists a Government ID and the latest month's payslip as suggested uploads, which are optional (see "Documents are optional" below); documents are synthetic PDF/JPG/PNG files up to 10 MB stored in Postgres, there is no OCR or virus scanning, the new application page has three consent checkboxes that are cosmetic: they only gate Submit in the browser, the backend never receives or stores consent and enforces nothing about it, and uploads that are never attached stay in the table.
- **New customers (assisted application):** a walk-in customer is registered with `POST /applicants` (loan officer only) when the application is submitted, from name, date of birth, declared income and obligations. Everything else is a simulated default: verified income equals declared (no mismatch trigger), 0 years as customer, bureau file `NONE` (thin-file referral), no sanctions or default flags. `GET /applicants` returns only the prefill fields. Employer is not captured (no column). Not covered by an OpenSpec change yet.
- **Applicant `employer`** (assisted application customer card): an optional, synthetic free-text column (migration `ApplicantEmployer1764800000000`). Every seeded demo customer has one so the card prefills it; walk-ins may leave it blank. Employer is display-only and does not feed the decision engine.
- **Drafts (application-drafts):** Save for later stores a partly filled application in its own `application_draft` table, not as an application: no status, reference, decision or activity-history row, and it never appears in lists, queues or search. Only the officer who saved a draft can see, resume or submit it (others get 404). A new customer is registered when Save for later is pressed, so an applicant row can exist for a draft that is never submitted. Uploaded documents attach to the draft and stay in the table if it is never submitted. There is no discard or expiry (the prototype keeps drafts 30 days). The consent boxes on the new application page are UI-only and not saved with a draft.
- **Decision date is the UTC calendar date.** Before 08:00 Manila time it is the previous day; this only matters for the age knockout on an applicant's birthday.
- **Simulator switches are tenant-administrator only (integrations-console):** `GET/PUT /simulators/credit-bureau`, `/core-banking` and `/disbursement` and the `/admin/*` routes answer 403 to every other role and 401 without a token. This replaces the earlier "open to every signed-in staff member" demo choice. Leo Santiago (`TENANT_ADMIN`, id `...0009`, WB-1009) is the seeded administrator.
- **`TENANT_ADMIN` is deny-by-default (integrations-console):** `RolesGuard` lets this role reach only routes whose `@Roles()` names it, plus `GET /auth/me` (`@AnySignedIn()`). A route added later without a role list is closed to the administrator, so the role cannot read cases, products or applicants. Other roles keep today's rule (no list means open).
- **Modes live in memory, the audit persists (integrations-console):** a restart resets each switch to its environment default while `admin_audit` rows stay, so the newest audit row may not match the live mode. The audit row is written before the mode changes; a crash between the two leaves a row for a change that did not happen.
- **The call log has no payloads (integrations-console):** `integration_call` stores service, operation, case, outcome (`OK`, `OUTAGE`, `TIMEOUT`, `ERROR`), latency and time only. It is append-only. A failed log insert is logged server-side (message only) and never changes the call's result.
- **Every provider is simulated (integrations-console):** the Integrations screen lists Sandbox and Live as "Not available in this environment". Status is derived from the switch mode, not probed. No real provider is ever called.
- **Unknown simulator mode is a 400 (integrations-console):** core banking and disbursement used to answer 422; all three switches now answer 400 problem-details, like the bureau switch.
- **Seeded applicant facts are aligned to the decision-engine fixtures**, so the seeded demo scores (746, 612, 668, 684, 705) are reproducible and unit tests and e2e share one source of truth.
- The decision runs in a second transaction after the application is saved; if it fails the case stays `SUBMITTED` (still 201) and the officer retries via `POST /applications/:id/decision`. One decision record per application (DB unique); `application.status` has a CHECK constraint that each later change extends.
- **Review reason is required on every referred-case recommendation.** A referred case's automated outcome is REFER, so any recommendation differs from it; `RR_OTHER` also needs a note.
- **Counter-offer is at most the requested amount** and inside product limits; a higher amount would be a new application.
- **Authority breach is only reachable by lowering the limit.** Seeded data cannot breach (product max ₱500,000 < Rina's ₱1,000,000; grades D/E never refer), so e2e tests lower Rina's limit or grades. The grade D/E block in `canApprove` is kept but unreachable. A breach is blocked and hinted ("Route to credit committee."); the approver can then route the case to credit committee (see the credit committee assumptions below).
- **An ungraded referral cannot be approved.** A `BUREAU_UNAVAILABLE` referral has no grade, so approval is refused with `NO_GRADE`; decline and return still work, and routing to credit committee is the way forward.
- **Approving a recommendation to decline is refused (422).** There are no terms to approve; the approver declines or returns.
- **Maker-checker on review:** the actor of the latest recommendation can never approve or decline that case, whatever their role. A return is not checked (it only hands the case back).
- **Backoffice payment preview duplicates the pricing rule** (integer BigInt maths, pinned to the API value 525,333 by a unit test and the F2 e2e); the API's `price()` stays the authority.
- **Offer acceptance is assumed once a loan is approved.** There is no borrower app, so the borrower's acceptance and e-sign are not modelled; booking starts from `APPROVED`.
- **First due date = booking (preparation) date + 1 month**, date-only in Asia/Manila (month-end clamps, Jan 31 -> Feb 28/29). It is frozen in the booking request.
- **Net disbursement = principal - 2% processing fee**, in integer centavos; the schedule and total repayable are on the full principal.
- **Simulated core banking and disbursement keep state in memory.** After an API restart a retry may create a new simulated account number (the stored loan account is still reused). Both share one timeout, `CORE_TIMEOUT_MS`.
- **Booking concurrency limits:** one open booking request per case (DB partial unique index); one confirm in flight per case (a second gets 409 `/problems/booking-in-progress`); a crashed attempt whose marker was never cleared is retryable after 30 s, a failed attempt at once; after any failed confirm, even a core outage with no account opened, the booking can only be retried, not rejected or re-prepared (accepted for the demo; a reversal is out of scope); idempotency keys are per endpoint and per case, and an `IN_PROGRESS` key older than 30 s may be taken over.
- **`DEMO_STAFF.limitLabel` is display-only.** The approver's "Limit ₱1,000,000 · grades A–C" is static copy kept in `config.ts` (`personaView` passes it through) so the UI needs no API call; the backend seed stays the authority and enforces the limit. The sign-in form currently does not show it.
- **Form sign-in uses simulated credentials, checked in the backoffice only.** The API has no passwords, so `signInWithCredentials` matches an email or employee ID plus one shared demo password (`lib/credentials.ts`, synthetic `employeeId`/`email` in `DEMO_STAFF`) and then calls the unchanged `POST /auth/demo-login` with the matched staff id. This gates the form only; the backend still enforces every role and limit. Real credentials would need an API change (out of scope for the MVP).
- **Booking reject keeps an audit row:** a rejected request stays (status `REJECTED`, with the checker and note); preparing again creates a new one.
- Staff header (change `staff-header`): no PRD requirement ID exists for the header or search; it follows the approved prototype's header. Bank name comes from `BANK_NAME` (default "Kalinaw Bank", synthetic, single-tenant). Prototype elements deliberately not built: PROD badge, account/role switcher, "Run simulation" button, notifications bell, role-title chip. User name, role label and Sign out live in the sidebar footer. Search is `GET /applications?q=&limit=` (name or reference substring, literal `%`/`_`), proxied by the Next route `/api/search` so the browser never holds the API token.
- **Stage SLA (work-queues):** wall-clock hours, no business calendar (PLT-005). Targets and owner queues: SUBMITTED 1h and REFERRED 8h (Loan officers), PENDING_APPROVAL 4h (Approvers), APPROVED 24h (Loan operations), PENDING_CHECKER 4h (Ops supervisor); DECLINED and DISBURSED are closed with no SLA. Due soon is 120 minutes or less left; way past is overdue by more than the stage target. Stage entry time is the latest activity-history row into the current status. The demo seed backdates stage entry at insert time (never by updating append-only history) so every SLA state is visible; states drift as time passes, so re-seed before a demo.
- **Booking checklist (booking-workspace):** computed in the backend (`bookingChecklist`) and enforced by `prepare`, which answers 422 naming each failed item and leaves the case `APPROVED` with no booking request. Items: approved terms exist, decision record stored, every product-required document attached, plus an informational "checked by a different user" item that only appears while a request is `PENDING` (confirm still enforces maker-checker with 403). KYC and payout-account items are left out because no data backs them. "Disbursed today" uses the Asia/Manila date. The booking workspace endpoint `GET /booking/workspace` is for LOAN_OPS and LOAN_OPS_SUPERVISOR only; its lists are capped at 50 rows. Cases approved before documents were required fail the checklist, so reset the demo database after merging.
- **Stage SLA (work-queues):** wall-clock hours, no business calendar (PLT-005). Targets and owner queues: SUBMITTED 1h and REFERRED 8h (Loan officers), PENDING_APPROVAL 4h (Approvers), APPROVED 24h (Loan operations), PENDING_CHECKER 4h (Ops supervisor); DECLINED, DISBURSED and WITHDRAWN are closed with no SLA, and INFO_REQUESTED keeps the Loan officers queue but has no SLA (it waits on the borrower). Due soon is 120 minutes or less left; way past is overdue by more than the stage target. Stage entry time is the latest activity-history row into the current status. The demo seed backdates stage entry at insert time (never by updating append-only history) so every SLA state is visible; states drift as time passes, so re-seed before a demo.
- **Documents are optional (document-request-flow):** a new application, and a submitted draft, never needs the product's listed documents. `documentIds` may be omitted or empty and the form's Submit never waits on an upload. Unknown, already-attached and other-user document ids are still refused (422). The product's `required_documents` list is kept as suggestions, labelled optional.
- **Withdraw ends the whole application (document-request-flow):** `POST /applications/:id/withdraw` moves a `REFERRED` or `INFO_REQUESTED` case to the terminal status `WITHDRAWN`, closes any open request as withdrawn, and is refused with 409 from any other status, including after approval. A withdrawn case accepts no further actions and is in no work queue. The optional note is stored in the activity-history action text ("Application withdrawn: <note>"), not in a separate column.
- **"Borrower has complied" is a staff-simulated action (document-request-flow):** there is no borrower channel, so the officer presses it. It takes no note, checks nothing (no item has to be received, and files cannot be attached to an existing application), closes the request as complied and returns the case to `REFERRED`, restarting the REFERRED SLA clock. History records who pressed it. A request needs at least one item or a message; no item or message is required and there is no required flag anywhere. At most one request is open per application (partial unique index); closed requests are kept.
- **Reassign is informational (document-request-flow):** `POST /applications/:id/reassign` sets `application.assigned_officer_id` on a `REFERRED` or `INFO_REQUESTED` case to a different loan officer and writes a history row ("Reassigned from X to Y", status unchanged). It does not lock the case: any loan officer can still act, and maker-checker and approval authority are untouched. There is no "active" flag on staff, so "an active loan officer" means any staff row with the `LOAN_OFFICER` role; the demo seed has a single one (Paolo Tan), so the first reassign can only target Paolo himself and a real second officer must be added to demo the picker.
- **Demo seed gains two cases (document-request-flow):** Teresa Lim (referred, then `INFO_REQUESTED` 26h ago with an open request, so it shows no SLA however long it waits) and Noel Garcia (referred, then `WITHDRAWN`). They are two new synthetic applicants, so the seed now has eight applicants and eight cases; both moves go through `transition()` with backdated history rows like the other demo cases.
- **Documents card shows what is missing and what was requested (document-request-flow):** the card lists the product's suggested documents that are not on file as "Missing", and every non-withdrawn information request item as "Pending" (request open) or "Received" (request marked complied). "Received" is the officer's mark, not a check: nothing is matched to an upload. Display only; no document is ever required. `GET /applications/:id` returns all requests as `informationRequests`.
- **Request form offers the needed documents (document-request-flow):** the items the officer can ask for are the product's needed documents that are not on file yet (by label), plus "Other document". A request item that matches a missing document row by label turns that row from "Missing" into "Requested" (request open) and "Received" (request marked complied). Still display only, with no required flag. The seeded Teresa Lim request asks for the Payslip and Government ID.
- **Recommendation callout and replaced terms (document-request-flow):** the Next action card shows every role the latest review step as a read-only callout: the loan officer's recommendation while the case is PENDING_APPROVAL ("Recommendation sent" for the officer, "Loan officer's recommendation" for others: action, counter terms, reason, note), and the approver's return with its note when the case is back at REFERRED. The Loan request card strikes through the amount, tenor and estimated monthly payment that a counter-offer (or the approved terms) replaced, with the new value beside it. Display only; the API holds the real terms.
- **Credit committee trigger (change `credit-committee`):** the PRD does not define committee thresholds, membership or quorum (LND-WF-010, LND-WF-004). The MVP trigger is a blocked approval: when an approver's own approval of the recommended terms is refused (`ABOVE_AUTHORITY`, `GRADE_NOT_ALLOWED` or `NO_GRADE`), that approver can route the case, with a note, to credit committee (`PENDING_APPROVAL` to `PENDING_COMMITTEE`). Routing a case the approver may approve is refused (422). The officer is not routed automatically; the approver decides first.
- **Committee membership and quorum 2 of 3:** membership is a flag on staff (`committee_member`), seeded for Rina Aquino, Jose Santos and Maria Villareal (approvers, synthetic, limit PHP 1,000,000, grades A-C). The member count is fixed when the case is routed and excludes the officer who made the live recommendation, who can never vote (maker-checker). Quorum is 2 approvals (approve, or approve with conditions); the case is declined once 2 approvals are out of reach. Each member votes once; votes and the resolution are append-only. Membership is not editable in the UI.
- **A committee-approved case with no grade is priced at grade E** (the most conservative rate, 2.0% monthly add-on). The bureau decision record is append-only, so it is not re-run when the bureau recovers; the minutes and the pack state "No bureau score: priced at grade E". A case that has a grade keeps it. The approved terms are the recommended amount and tenor.
- **Committee conditions are recorded, not enforced.** Conditions from "approve with conditions" votes are stored on the resolution and printed in the minutes; booking does not check them. Minutes are generated text from stored data (date in Asia/Manila, votes, conditions, quorum, pricing grade). Committee SLA is 48h, owner Credit committee, shown in the approvers' work queue at the Approval stage. A staff member who is not a committee member (or not an approver) gets 403 from the committee endpoints.
- **Committee demo case:** the seed creates "Nina Castillo", submitted while the bureau is in OUTAGE (so referred with no score) and recommended for approval by Paolo Tan, left in `PENDING_APPROVAL`. The demo starts at Rina's blocked approval, then Route to committee. Out of scope: home loans, collateral, LTV, head-of-credit level, related-party or policy-exception flags, meeting scheduling, officer-authored packs.
- **Promise to pay (promise-to-pay):** a promise is not a contact, so it lives in its own append-only `promise_to_pay` table and does not count toward contact hours or the daily contact limit. Status is derived on read, never stored: KEPT when the loan's overdue amount has come down by at least the promised amount since the promise was recorded (the amount is stored with the promise, because there is no repayment posting and so no payment dates); otherwise BROKEN once `payBy` is before the business date; otherwise OPEN. New installments falling due raise the overdue amount and can hide a payment, accepted for a 14-day window. KEPT and BROKEN are derived, so they write no activity-history rows; only recording writes one (`PROMISE_RECORDED`, null to OPEN). The amount is at most the overdue amount and `payBy` is the business date to +14 days. Lorna Medina's seeded promise is recorded 10 days before the seed date and due 3 days before it, so it is BROKEN only while the clock is at or near the seed date; re-seed before a demo.
- **Restructuring (restructuring):** a restructure spreads the loan's outstanding principal (the principal of every installment not fully paid) over 1 to 36 equal monthly installments, with the remainder on the last one. It adds no interest or fees: the interest and fees that were still to come are forgiven, a deliberate MVP simplification. An optional payment holiday adds one month, so the first due date is the business date plus 1 month, or plus 2 with the holiday, regardless of the old due dates. On booking, the old unpaid installments are kept for history and marked superseded (never deleted), the new installments continue the numbering, and DPD, overdue and outstanding are computed from the live schedule only, so the loan leaves the collector queue. A loan can have one active request (REQUESTED, PROPOSED or APPROVED) at a time and only while delinquent. The proposer can never approve, whatever their role; the approver's authority is checked against the outstanding principal stored with the proposal and the loan's grade, and a request above it is blocked with the credit-committee hint (committee routing itself is out of scope). A promise to pay that is OPEN when a restructure books derives as KEPT afterwards, because the overdue amount drops to 0; no promise row is changed. The borrower app is simulated by `POST /simulators/borrower/restructure-requests`, which, like the other simulators, is open to any signed-in staff member. Core banking is simulated in memory, so a restart forgets its restructures.
- **Write-off (write-off):** eligibility starts at 120 DPD (the strategy table's "Review for write-off" band starts at 90+, the write-off itself at 120). The written-off amount is the loan's outstanding principal when the collector recommends it; unpaid interest and fees are not written off as a separate figure, and partial write-offs are out of scope. The approver's authority is checked against that amount and the loan's grade, and a request above it is blocked with the credit-committee hint (no committee routing). The recommender can never approve, whatever their role; reject has no maker-checker check because only approvers can reject. The write-off is recorded in the app only: core banking is not notified, and there is no reversal. A loan is written off when it has a WRITTEN_OFF request (derived, no flag on `loan_account`); written-off loans leave the collector queue and summary, and new contacts, promises and restructure requests on them are refused with 422 `/problems/written-off`. A loan with an active restructure (REQUESTED, PROPOSED or APPROVED) cannot be recommended. Recoveries are append-only, need an `Idempotency-Key` (money received), are capped at the unrecovered amount and dated on or before the business date. No seed data: Arnel Pascual (LN-90004, 128 DPD) is recommended live in the demo.

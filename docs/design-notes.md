# WhiteBank Lending MVP: Design Notes

Status as of 30 Nov 2026. Items marked **(in progress)** are being built on branches that had not merged into `main` when this was written.

## 1. Problem and scope

Bank staff need to take a personal loan from application to an automated decision, then through manual review and approval, then to booking. They also need a record they can audit: who did what, on what data, under which rule version. The MVP is a web staff console (`apps/backoffice`) backed by an API (`apps/api`). All data is synthetic, and every external provider (credit bureau, core banking, disbursement) is simulated in the app with a switch that injects failures.

**Intended users** (seeded, one per role): loan officer (Paolo Tan) captures and recommends; approver (Rina Aquino, ₱1,000,000 limit, grades A–C) decides referrals; loan operations (Marco Bautista) prepares bookings; operations supervisor (Ella Reyes) confirms them; credit committee members vote on escalations; collections officer works delinquent loans; tenant admin (Leo Santiago) runs the simulator switches.

**Success criteria for this release**
1. F1 (Maria Santos) goes from application to a disbursed loan with no manual review, and F2 (Joel Reyes) goes through referral, recommendation, approval and booking, both in the deployed dev environment.
2. Every rule, permission, authority limit and maker-checker check holds when the UI is bypassed (direct API calls answer 403/422).
3. Any decision can be replayed from its stored snapshot to the same outcome.
4. A loan's schedule totals reconcile to principal plus interest to the centavo, and a repeated or retried booking never creates a second account or disbursement.
5. A bureau outage refers the case instead of declining it, and a core banking outage during booking can be retried safely.
6. All of the above are pinned by automated tests that pass on `main`.

**Key assumptions** (full list in `docs/CONTEXT.md` → Assumptions)
- The scorecard is a deterministic points table (PL-Score 3.2), not ML. F1 scores 746, not the PRD's 742, because 742 is unreachable with the PRD's own table; the outcome (grade A, approve) is the same.
- Interest is a flat monthly add-on rate by grade. Total interest and fee round half-up to the centavo; installment parts are floored and the remainder goes on the last installment.
- DTI uses the grade-C installment, in whole basis points rounded down, with strict thresholds.
- Booking is maker-checker inside Loan Operations: the preparer (loan ops) and confirmer (supervisor) must differ.
- All staff roles can view cases; actions are role-restricted. Borrower actions (acceptance, e-sign, complying with an info request) are simulated staff-side events.
- Simulator modes and the business clock live in memory and reset on restart; their audit rows persist.

Out of scope for the whole MVP: a borrower app (borrower actions are staff-pressed simulated buttons or endpoints), real e-sign, multi-tenancy, OCR, ML scoring (the scorecard is a deterministic points table) and mobile.

### PRD flows: built, partial, deferred

| Flow | Status | What exists / what is missing |
|---|---|---|
| F1 Auto-approve | **Built** | Officer submits; knockouts, scorecard (PL-Score 3.2) and bands decide; an approved case goes to booking (maker-checker), then core account, schedule and disbursement. |
| F2 Referred loan | **Built** | Referral triggers, case view, officer recommendation (approve / decline / counter-offer with reason code), approver within authority, booking. See section 2. |
| F3 Assisted application | **Partial** | Customer card, walk-in registration, optional documents, drafts, information requests, withdraw, reassign. Missing: OCR, consent captured on behalf of the borrower (the consent boxes only exist in the UI and are not stored), and a real income-mismatch trigger for walk-ins (verified income defaults to declared income). |
| F4 Email / file intake | **Built (PR #42)** | Spreadsheet import, email bundles, intake batches and draft history. Structured files only; no OCR. |
| F5 Escalated approval | **Partial** | Credit committee: blocked approval, then route, then 2-of-3 quorum, minutes, conditions recorded. Not built: secured lending, collateral, LTV, head-of-credit level. |
| F6 Sanctions / compliance | **Partial** | The sanctions knockout declines with a reason code. **(In progress:)** escalation to Compliance and a KYC/AML screening simulator. |
| F7 Collections | **Built (C1–C5)** | Delinquency queue with DPD buckets, contacts with hours and daily-limit rules, promise to pay, restructuring, write-off with recoveries. Agency placement (CLX-006) is Phase 2. |
| F8 Administration | **Mostly deferred** | Only the Integrations console exists: tenant admin switches simulator modes, sets the business clock, and sees the call log and audit. No product, rule or user administration. |

## 2. Referred-loan journey (F2)

Seed data: Joel Reyes asks for ₱200,000 over 36 months. He has a thin bureau file and scores 612, grade C, so the case is referred. Paolo Tan (loan officer) counter-offers ₱120,000 over 36 months. Rina Aquino (approver, ₱1,000,000 limit, grades A–C) approves. Marco Bautista prepares the booking and Ella Reyes confirms it.

```mermaid
sequenceDiagram
  actor O as Officer (Paolo)
  actor A as Approver (Rina)
  actor M as Loan ops (Marco)
  actor S as Supervisor (Ella)
  participant API
  participant B as Bureau sim
  participant C as Core / Disbursement sims
  O->>API: POST /applications
  API->>B: fetch report (timeout, outage)
  API-->>O: REFERRED + decision record (612 C, REF_THIN_FILE)
  O->>API: recommendation COUNTER_OFFER 120,000/36 + reason code
  API-->>O: PENDING_APPROVAL
  A->>API: approval APPROVE
  API-->>A: APPROVED (authority + maker-checker checked)
  M->>API: prepare booking (Idempotency-Key)
  API-->>M: PENDING_CHECKER
  S->>API: confirm booking (Idempotency-Key)
  API->>C: open account, pay out
  API-->>S: DISBURSED, loan account + 36-row schedule
```

### Acceptance criteria (each one has an automated test in `apps/api/test/decisioning.spec.ts`, `review-approval.spec.ts` or `booking.spec.ts`)

1. With Joel's data the engine gives score 612 / grade C and outcome REFER, with readable reason codes. The decision record stores the inputs snapshot, rule-set and scorecard versions. Running it again on the same snapshot gives the same outcome.
2. Bureau outage or timeout on a case with no knockout gives REFER with `BUREAU_UNAVAILABLE`, never DECLINE.
3. Only a loan officer can recommend. A reason code is always required, and `RR_OTHER` also needs a note. A counter-offer must be inside product limits and no more than the requested amount. Otherwise the API answers 422.
4. Only an approver can approve. Approval is refused with 403 `/problems/authority-breach` when the amount is above the approver's limit, the grade is not allowed, or there is no grade (hint: "Route to credit committee."). The approver who made the latest recommendation cannot approve or decline it (403 `/problems/maker-checker`).
5. `RETURN` needs a note and puts the case back to `REFERRED`.
6. The approved terms (amount, tenor, grade, monthly payment) are priced in integer centavos. The F2 monthly payment is ₱5,253.33 (525,333 centavos). The 36 installments add up exactly to principal plus interest.
7. Booking: only loan ops can prepare and only the supervisor can confirm. The preparer can never confirm. Both calls need `Idempotency-Key`, and a repeated key returns the original response. If core banking fails, the API answers 503, the case stays `PENDING_CHECKER`, and a retry with a new key creates no duplicate account or disbursement.
8. Every status change writes an activity-history row (actor, action, from, to, time). The case page, decision record, loan account, schedule and disbursement all agree.

## 3. System diagram

```mermaid
flowchart LR
  subgraph Browser
    UI[Staff console<br/>Next.js 16 apps/backoffice]
  end
  subgraph Server
    BFF[Next server actions + /api proxy<br/>holds JWT in httpOnly cookie]
    API[NestJS 11 apps/api<br/>composition + Swagger]
    subgraph base[packages/base feature modules]
      APP[application / review / committee]
      DEC[decisioning engine<br/>rules v4 + PL-Score 3.2]
      BK[booking + schedule + idempotency]
      CLX[collections C1-C5]
      ADM[admin: switches, clock, call log, audit]
      SIM[simulators]
    end
    CORE[packages/core<br/>roles, RolesGuard, money, RFC 9457]
    PORTS[packages/contracts<br/>CreditBureau / CoreBanking / Disbursement ports]
  end
  DB[(PostgreSQL 16<br/>append-only triggers, CHECK constraints)]
  UI --> BFF --> API --> base
  base --> CORE
  DEC --> PORTS
  BK --> PORTS
  PORTS -.implemented by.-> SIM
  base --> DB
```

The browser never holds the API token. Server actions and the `/api/search` proxy call the API with it. The decision engine is pure code in `packages/base/src/decisioning/engine`. Simulators are in-memory adapters behind the ports in `packages/contracts`, and each one has `NORMAL`, `OUTAGE` and `TIMEOUT` modes.

## 4. Application lifecycle

Statuses come from `ApplicationStatus` in `packages/base/src/application/application.entity.ts`, and a DB CHECK constraint enforces them.

```mermaid
stateDiagram-v2
  [*] --> SUBMITTED: officer submits
  SUBMITTED --> APPROVED: engine auto-approve
  SUBMITTED --> REFERRED: engine refer (incl. bureau outage)
  SUBMITTED --> DECLINED: knockout / score below band
  REFERRED --> PENDING_APPROVAL: officer recommends
  REFERRED --> INFO_REQUESTED: request info
  INFO_REQUESTED --> REFERRED: borrower complied (simulated)
  REFERRED --> WITHDRAWN
  INFO_REQUESTED --> WITHDRAWN
  PENDING_APPROVAL --> APPROVED: approver (within authority)
  PENDING_APPROVAL --> DECLINED: approver
  PENDING_APPROVAL --> REFERRED: return with note
  PENDING_APPROVAL --> PENDING_COMMITTEE: blocked approval routed
  PENDING_COMMITTEE --> APPROVED: 2 of 3 approve
  PENDING_COMMITTEE --> DECLINED: quorum out of reach
  APPROVED --> PENDING_CHECKER: loan ops prepares
  PENDING_CHECKER --> APPROVED: supervisor rejects
  PENDING_CHECKER --> DISBURSED: supervisor confirms
  DECLINED --> [*]
  WITHDRAWN --> [*]
  DISBURSED --> [*]
```

If the decision step itself fails, the case stays `SUBMITTED` and the officer can retry `POST /applications/:id/decision`. A failed booking confirm keeps the case in `PENDING_CHECKER`, and from there it can only be retried. Borrower offer acceptance is not modelled yet: booking starts from `APPROVED`. **(In progress:)** a borrower offer-acceptance step between approval and booking. Once it merges, this diagram needs the new status.

## 5. Security boundaries

- **Backend role guard.** `RolesGuard` (`packages/core`) checks `@Roles()` on every route. A JWT comes from `POST /auth/demo-login` and every other call needs it. The UI hides actions only for convenience. Tests in `staff-access.spec.ts` and each feature spec call forbidden routes directly and expect 403.
- **Tenant admin is deny-by-default.** `TENANT_ADMIN` reaches only routes that name it, plus `GET /auth/me`. So the admin cannot read cases or applicants, and a route added later stays closed to it. The simulator switches (`/simulators/credit-bureau`, `/core-banking`, `/disbursement`, `/clock`) and `/admin/*` are admin-only, and each change writes an `admin_audit` row. Exception: the borrower simulator `POST /simulators/borrower/restructure-requests` is open to any signed-in staff member.
- **Maker-checker** is checked in the services, regardless of role. The author of the latest recommendation cannot approve or decline it. The booking preparer cannot confirm. A restructure proposer cannot approve it. A write-off recommender cannot approve it. The officer who made the recommendation cannot vote in committee.
- **Authority limits.** The approver's limit (centavos) and allowed grades are stored on `staff`. They are checked on approval, restructure approval and write-off approval. A breach is a 403 with the committee hint.
- **Integrity in the database.** `activity_history`, decision records, committee votes and resolutions, and collection activity are append-only through DB triggers. A status CHECK constraint, partial unique indexes (one open booking request, one open information request) and row locks (`SELECT ... FOR UPDATE` on the loan) guard against concurrent writes.
- **Idempotency.** Booking prepare, confirm, restructure booking and write-off recoveries need `Idempotency-Key`. Keys are stored per endpoint and per case. A repeated key replays the stored response, including a stored failure.
- **Data.** Synthetic data only, no real provider calls, RFC 9457 error bodies, no secrets or personal data in logs (ADR-0001 R9). The integration call log stores outcome and latency, never payloads.
- **Sign-in is simulated.** The console checks a shared demo password (`lib/credentials.ts`) and then calls the passwordless demo login. This gates the form only. Real authentication is out of scope.

## 6. Key technical decisions

### D1. Money is integer centavos everywhere (ADR-0001 R1, R2)
Amounts are `bigint` centavos in the DB, the domain and the API. `decimal.js` is used only for intermediate rate maths. Total interest and the processing fee are rounded half-up to the centavo. Each installment's principal and interest are floored and the remainder goes on the last installment, so the schedule total equals principal plus interest exactly.
- *Alternatives:* Postgres `numeric` with a decimal library end to end; JavaScript `number` in pesos.
- *Why this:* no float drift, integer comparisons are trivial, and totals reconcile exactly with core. `numeric` would also be exact but leaks decimal objects and string serialisation into every layer.
- *Trade-offs / risks:* every DTO and UI field has to convert. The backoffice payment preview copies the pricing rule in BigInt, and a unit test plus the F2 e2e test pin it to the API value (525,333) so the two cannot drift apart unnoticed. Flat add-on interest is simple and exact but overstates the effective rate compared to amortised (diminishing-balance) pricing.
- *Reconsider if:* the bank requires diminishing-balance amortisation, sub-centavo rates, or multi-currency.

### D2. Append-only decision records for reproducibility (R4, R7)
Each application has one decision record (DB unique). It stores the full inputs snapshot, rule-set version (v4), scorecard version (PL-Score 3.2), config version, rule results, reason codes and outcome. A trigger blocks updates. The engine is a pure function, so the same snapshot always gives the same result. Seeded applicant facts come from the engine's test fixtures, so the demo scores (746, 612, 668, 684, 705) match the unit tests.
- *Alternatives:* store only the outcome and reason codes and recompute on demand; event-source the whole case.
- *Why this:* recomputing from live data cannot reproduce a decision once the applicant or rules change. Full event sourcing is too heavy for a weekend slice; one immutable snapshot row gives the audit property cheaply.
- *Trade-offs / risks:* an auditor can replay any decision and later bureau recovery does not rewrite history, but snapshots duplicate applicant data (a privacy and retention concern in production). A correction needs a new record or a manual path. For example, a committee-approved case with no score is priced at grade E rather than being re-scored. The demo seed backdates history by inserting rows with an `at` time, never by updating them.
- *Reconsider if:* re-decisioning becomes a normal path (then version decisions per application instead of one unique record), or snapshot size or retention rules require referencing a separate immutable applicant version.

### D3. Idempotency keys and simulated services with failure injection (R5, R6)
Core banking, disbursement and the bureau are ports in `packages/contracts`, with in-memory simulators whose mode is `NORMAL`, `OUTAGE` or `TIMEOUT`. Calls go through a timeout and a call recorder. Booking confirm is idempotent at two levels: the HTTP key replays the stored response, and core banking is keyed by the application reference, so a retry with a new key reuses the account and skips steps already done. A crashed attempt can be retried after 30 s. A second confirm while one is running gets 409.
- *Alternatives:* rely only on a unique constraint on the loan account; a status check ("already booked?") without keys; a message queue with exactly-once consumers.
- *Why this:* a unique constraint stops a second account but cannot return the original response to a client that timed out; a status check races under concurrency; a queue is infrastructure the slice does not need. Stored keys plus a natural key on the core side cover both the client retry and the crashed-midway case.
- *Trade-offs / risks:* a failed booking is safe to retry, and the demo can show outage and recovery live. But a repeated key also replays a failure, so the UI generates a new key on every Retry click. Simulator state is in memory, so after an API restart a retry may get a new simulated account number (the stored loan account is still reused). There is no reversal or compensation after a partial failure (account opened, disbursement failed); the case stays `PENDING_CHECKER` until a retry completes it.
- *Reconsider if:* a real core banking provider does not accept our reference as its idempotency key, or booking moves across services (then an outbox with compensating actions).

## 7. Limitations

- No borrower app. Acceptance, e-sign, "borrower complied" and borrower restructure requests are simulated. Offer acceptance is being added **(in progress)**.
- Sign-in uses a shared demo password. Single tenant, no user or product admin screens.
- Documents are stored as `bytea` with no OCR or virus scan. Unattached uploads stay in the table. Consent is not stored.
- Simulator modes and the business clock are held in memory and reset on API restart (the audit rows persist).
- Collections DPD is computed in the app from the schedule. There is no repayment posting, so promise status is derived from the overdue amount. Restructuring forgives future interest. Write-off does not notify core banking and cannot be reversed.
- Committee conditions are recorded but not enforced at booking. Membership is a seeded flag.
- SLA uses wall-clock hours with no business calendar. Seeded SLA, DPD and contact states drift with real time, so reseed (or set the clock) before a demo.
- Only one loan officer is seeded, so Reassign needs a second officer to show a real choice.
- Grade D/E approval blocks exist but seeded data cannot reach them. Tests lower the limits to exercise them.
- Concurrency is guarded by row locks, partial unique indexes and idempotency keys within one Postgres instance; it has not been load-tested.

## 8. Next steps (most valuable first)

1. **Real authentication** (SSO / per-user passwords, MFA) in place of the shared demo password.
2. **Borrower offer acceptance and e-sign** as a real step between approval and booking, with consent stored.
3. **Booking compensation**: reverse or reconcile a partial failure (account opened, disbursement failed) instead of relying on retry.
4. **Persist simulator modes and the business clock**, so a restart cannot desynchronise them from the audit.
5. **Rule and product administration** with versioned rule sets, so a change creates a new version instead of a deploy.
6. **Repayment posting from core banking**, so collections DPD comes from real payments rather than the schedule.
7. **Diminishing-balance pricing** if the bank's product requires it (see D1).

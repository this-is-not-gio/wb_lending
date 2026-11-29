# Epic: Collections — Flow F7 (delinquent loan through restructuring)

**Status:** in scope, added 29 Nov 2026, target **complete by Mon 30 Nov 2026 afternoon**.
Sources: PRD §6.8 Collections (LND-CLX-001…008), flow F7, CMP-009, SS-007, WF-005; approved prototype screens `delinquency`, `collector`, `loan`, `restructuring`, `writeoff`, `strategies`.
User: **Jun Ramos, collections team lead**. Approver for restructuring and write-off: **Rina Aquino**.

## F7 as the acceptance journey
Teresa Villanueva, 34 days past due:
1. **Daily feed** — core reports 34 DPD; loan sits in the 31–60 bucket; automated reminders already sent. (CLX-001, CLX-003)
2. **Collections works the case** — Jun opens her from the collector queue, logs a call and a promise to pay; contact rules block off-hours contact. (CLX-004, CLX-007, CMP-009)
3. **Restructuring** — Teresa's request (simulated borrower app) arrives; Jun proposes new terms; Rina approves; the new schedule is booked in core. (CLX-005, SS-007, WF-005)
4. **Write-off if needed** — Arnel Pascual (128 DPD) is recommended for write-off, approved within authority, recoveries tracked. (CLX-008)

Demo pass = steps 1–3 end to end on the deployed app; step 4 if delivered.

## Requirement coverage

| ID | Requirement | MVP treatment | Slice |
|---|---|---|---|
| CLX-001 | Daily delinquency feed, buckets 1–30/31–60/61–90/90+ | DPD computed in-app from installments + simulated business date (stands in for core's 02:00 feed); fixed buckets | C1 |
| CLX-002 | Strategies by bucket | Static, read-only bucket → actions table drives "next action" | C1 |
| CLX-003 | Automated reminders | Seeded "SMS reminder sent · Automated" contacts; no real sending | C1 |
| CLX-004 | Collector queue, contact logging, outcome codes, promise-to-pay | Full | C1–C3 |
| CLX-005 | Restructuring proposals, approval, booked in core | Full, maker-checker, idempotent core booking | C4 |
| CLX-007 / CMP-009 | Contact hours and frequency | Backend-enforced 08:00–20:00 Manila, max 3 per loan per day | C2 |
| CLX-008 | Write-off recommendation + recovery | Recommend → approve within authority → record recoveries | C5 |
| CLX-006 | Agency assignment | Phase 2 in PRD — not built | — |
| RPT-004/005 | Roll rates, collection performance | Not built (bucket KPIs only) | — |

## Fit with the existing MVP
- **DPD source:** existing `loan_account` + `installment`; add `installment.paid_centavos`. `DPD = asOf − due date of oldest installment not fully paid` (0 if none). Pure, unit tested.
- **Business clock:** `GET/PUT /simulators/clock` (optional Asia/Manila date-time override), same pattern as the bureau switch. Drives DPD and contact hours, so 9:15 PM blocking is demoable.
- **Role:** new `COLLECTIONS` role, staff Jun Ramos. Collection writes are backend-guarded to that role; restructuring/write-off approval to `APPROVER`. Compliance/risk viewers are out of MVP roles.
- **Seed (synthetic):** Teresa Villanueva 34 DPD (31–60, open restructuring request), Edwin Salazar 12 DPD (1–30, 3 contacts today), Lorna Medina 63 DPD (61–90, broken promise), Arnel Pascual 128 DPD (90+). Inserted directly as historical loan accounts.
- **Non-negotiables:** centavos; append-only contacts; activity-history row per state change; maker-checker on restructuring and write-off; idempotency key on restructure booking and repayment posting; core failure switch reused.

## Slices (one OpenSpec change each, in order)

### C1 `collections-queue` — CLX-001/002/003/004
- Migration: `installment.paid_centavos`, role, Jun Ramos, delinquent seed.
- Domain: `dpd()`, `bucket()`, `overdue()`, outstanding.
- API: `GET /collections/queue` (DPD > 0, sorted, bucket, overdue, last contact, next action from strategy table, promise, flags); `GET /collections/summary` (count + overdue per bucket). Clock simulator.
- UI: Delinquency overview KPIs + Collector queue; sidebar + sign-in persona.
- Scenarios: DPD 0 when nothing due; oldest unpaid drives DPD; partial payment still unpaid; bucket edges 30/31, 60/61, 90/91; current loans excluded; non-collections 403.

### C2 `collection-contacts` — CLX-004/007, CMP-009
- `collection_contact` (append-only): channel CALL/SMS, outcome SPOKE/NO_ANSWER/WRONG_NUMBER/REFUSED/SMS_SENT, note, actor, time.
- API: `POST /collections/accounts/:id/contacts`, `GET /collections/accounts/:id`.
- Backend rules: 422 `/problems/contact-hours` outside 08:00–20:00 Manila; 422 `/problems/contact-limit` on the 4th same-day contact per loan.
- UI: loan collection view, Log call, Send SMS, rules panel with blocked reason.
- Scenarios: 08:00 & 19:59 allowed, 07:59 & 20:00 refused; 4th refused; resets next day; current loan refused; history row.

### C3 `promise-to-pay` — CLX-004
- `promise_to_pay`: amount, pay-by date, status derived OPEN/KEPT/BROKEN.
- Rules: 0 < amount ≤ overdue; pay-by within asOf..asOf+14d; one open promise per loan (partial unique index); recording a promise is not a contact.
- Broken promise → "Escalated" flag in queue.
- Scenarios: valid; zero/over-overdue/past/beyond-14d refused; second open refused; broken after date; 403.

### C4 `restructuring` — CLX-005, SS-007, WF-005
- `restructure_request`: source (BORROWER simulated / COLLECTOR), reason, proposed tenor for remaining balance, optional 1-month holiday, status REQUESTED → PROPOSED → APPROVED → BOOKED | REJECTED.
- Collector proposes; approver approves/rejects; **proposer can never approve**; approval of outstanding balance checked against approver authority.
- Booking via core simulator with idempotency key: unpaid installments are closed and a new schedule over the outstanding principal is generated (integer centavos, remainder on last installment; no new interest on restructure — assumption); DPD returns to 0.
- `POST /simulators/borrower/restructure-requests` stands in for the borrower app.
- UI: Restructuring list, Propose modal on loan view, approver tab.
- Scenarios: propose; approve → booked, DPD 0, schedule total == outstanding; self-approve 403; non-approver 403; above authority blocked; repeat booking key returns original; core outage → retryable, nothing duplicated.

### C5 `write-off` — CLX-008 (stretch)
- Eligible at DPD ≥ 120 (strategy table); collector recommends; approver approves within authority (maker-checker); status WRITTEN_OFF; recoveries recorded as amounts (centavos) with running total.
- Scenarios: <120 refused; self-approve refused; above authority blocked; recovery recorded.

### Not built
Agency (Phase 2), strategy configuration UI, real SMS/email/push, roll rates and performance reports, complaint logging, compliance oversight screen.

## Plan for today
C1 → C2 → C3 → C4 complete F7 steps 1–3 (the demo). C5 if time remains. Repayment posting (cure by payment) is dropped: restructuring is the cure in F7.

## Assumptions to record in CONTEXT.md as slices land
- DPD is computed in-app from installments and the business date (stand-in for core's daily feed).
- Clock switch open to every signed-in staff member (same demo choice as bureau).
- Contact limit counts calls + SMS per loan per Manila day; promises don't count.
- Restructure re-amortises outstanding principal with no added interest; holiday shifts first due date by one month.
- Only the collections role sees collections screens; approver sees only the restructuring/write-off approval tab.

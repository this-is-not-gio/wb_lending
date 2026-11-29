## Context
- `cases/[id]/page.tsx` is a server component. It calls `getApplication(id)`, which returns `application`, `applicant`, `product`, `history`, `decision`, `reviewActions`, `approvedTerms`, `bookingRequest`, `loanAccount`, `schedule`, `disbursement`, plus `getMe()` and `getSimulatorModes()`.
- `DecisionRecord` (backoffice `lib/types.ts`) has outcome, score, grade, `probabilityOfDefaultBp`, `dtiBasisPoints`, `ruleResults` (id, type, passed, value, threshold), `reasons` (code, staff text), `triggers`, `ruleSetVersion`, `scorecardVersion`, `productConfigVersion`, and the API also sends `inputSnapshot` (applicant facts, bureau result `{status:'OK', fileType}` or `{status:'UNAVAILABLE'}`, product config), but the backoffice type does not declare it yet; this change adds it.
- `decision-panel.tsx`, `review-panel.tsx` (client, recommendation and approver forms) and `booking-panel.tsx` (client, prepare/confirm/reject/retry and simulator switches) hold today's UI and logic. `lib/decision.ts`, `lib/review.ts`, `lib/booking.ts` hold their pure helpers and are tested.
- Prototype reference (case screen): crumb; header with name and a facts line; status pill, SLA and "Decision record" on the right; stage bar; trigger banner; split layout. Left: Decision summary, Policy rule results, Bank statement analysis, Credit bureau + Relationship (two columns), Checks. Right: Next action, Borrower side (simulated), Documents, Activity history.

## Goals / Non-Goals
**Goals:** the prototype's structure and card set, filled with our real data; every current action still works; a decision record sheet; cards built as separate components so each can be restyled later on its own.

**Non-Goals:**
- Final visual polish of each card (later changes, one card at a time).
- Cards with no data source in the MVP: Bank statement analysis (no statement data) and Borrower side (no borrower flow yet). They are omitted, not faked.
- AI recommendation, credit memo, request information, reassign, withdraw, reveal government ID: prototype actions we do not support.
- The SLA chip in the header (comes from `work-queues`).
- Any backend or permission change.
- Today's purpose, date of birth and product-limits facts are dropped from the page (no spec requires them); noted in the AI_LOG entry.

## Decisions
1. **Layout:** breadcrumb (existing `BreadcrumbTail`), header, stage tracker, outcome banner, then a grid: `lg:grid-cols-[minmax(0,1fr)_360px]` with the left stack and right stack; one column below `lg`. Cards use shadcn `Card` (`CardHeader` with title and an optional right-side tag, `CardContent`). The legacy `Card`/`Facts` from `components/legacy` are no longer used on this page.
2. **Header (`components/case/case-header.tsx`):**
   - Title: `applicant.fullName`.
   - Facts line, items separated by a dot: "**{product.name}** · {amount} over {tenor} months"; "Created {date, en-PH, short month + time}"; reference in `Mono`; "Config {product config version}" (from `decision.productConfigVersion`, falling back to `product.configVersion`).
   - Right side: `StatusBadge` and an outline "Decision record" button (disabled with a tooltip when there is no decision).
3. **Stage tracker (`lib/stages.ts` + `components/case/stage-tracker.tsx`):** stages `Submitted, Decision, Review, Approval, Booking, Pending checker, Disbursed`. Pure `stageTrack(status, history)` returns each stage as `done | current | todo | skipped`, or a stop marker:
   - SUBMITTED → Submitted current.
   - REFERRED → Submitted, Decision done; Review current.
   - PENDING_APPROVAL → Review done; Approval current.
   - APPROVED → if history shows a referral, Review and Approval done; if auto-approved, Review and Approval `skipped`. Booking current.
   - PENDING_CHECKER → Booking done; Pending checker current.
   - DISBURSED → all done (skips as above).
   - DECLINED → the stages reached (from history) done, then a "Declined" stop marker; later stages hidden.
4. **Outcome banner (`lib/case-banner.ts`):** from the decision: APPROVE → tone ok, "Auto-approved. Score {score} ({grade}) in the auto-approve band; all policy rules passed."; REFER → tone warn, "Referred to human review." plus the reason texts joined; DECLINE → tone danger, "Auto-declined." plus the reasons and "The borrower sees plain-language reasons without scores."; no decision → no banner.
5. **Decision summary card:** big score number; grade tile (a small coloured square A green → E red; if `work-queues` has merged first, reuse its `grade-tile`, otherwise add `components/case/grade-tile.tsx` and the later change dedupes); a score scale bar from 450 to 820 with the decline (<600) / refer (600–699) / approve (700+) zones and a marker at the score; caption "Bands from rule set {version}: decline below 600 · refer 600–699 · approve 700+"; a key-value list: Probability of default, Debt-to-income, Scorecard, Rule set. "Top reasons" as chips: every decision reason shown as a negative chip ("− text"); when there are none, a positive chip "+ All policy rules passed". A "Triggers" line lists the decision's triggers (or "None"), keeping the existing `automated-decisioning` requirement "Decision panel in the case view". No decision record at all: the card shows "No decision yet" (same requirement). Card tag: the decision record id in mono. No score (bureau unavailable or knockout): show "Not scored" with the reason (knockout ended the pipeline / bureau unavailable). Band thresholds come from `lib/decision.ts` constants that match the engine (`600`, `700`, clamp `450–820`); a test pins them.
6. **Policy rule results card:** one row per `ruleResults` entry: a circular icon (✓ green passed, ✕ red failed knockout, ! amber failed referral), the rule label (`ruleLabel`), and on the right the value vs threshold (`formatRuleValue`, `formatRuleThreshold`). Tag "Rule set {version}".
7. **Credit bureau card:** Provider "Simulated credit bureau"; File (Full / Thin / None, or "Unavailable" in red when the snapshot's bureau status is UNAVAILABLE); Outcome effect (e.g. "Thin file: referral trigger"). **Relationship card:** Customer since ("{n} years"), Verified monthly income, Declared monthly income, Monthly obligations, Stable inflow (Yes/No), Recent missed payment (Yes/No). Tag "Simulated core banking". Both read the decision's `inputSnapshot` (what the engine saw), falling back to `applicant` when there is no decision.
8. **Checks card (`lib/checks.ts`):** a table Check | Provider | Result built from the snapshot and rule results: Sanctions screening (Simulated AML; Clear / Match), Existing default (Simulated core banking; None / Default found), Credit bureau file (Simulated credit bureau; Full / Thin / None / Unavailable), Income verification (Simulated core banking; Within 15% / Mismatch). Results are pills: ok, warn (Thin, Mismatch) or bad (Match, Default found, Unavailable).
9. **Review card and Loan account card** (left column): the read-only parts of today's panels: recommendation/approval history and approved terms (`components/case/review-history-card.tsx`); loan account number, schedule table and disbursement (`components/case/loan-account-card.tsx`). Shown only when they have content.
10. **Next action card (right column, `components/case/next-action-card.tsx`):** hosts the interactive parts of today's `ReviewPanel` and `BookingPanel`, moved as-is (same server actions, same validation, same error display). When the role has nothing to do at this status: "No action for your role at this stage." plus who acts next (e.g. "Waiting for an approver."). Simulator switches stay with the booking action.
11. **Documents card:** empty state "No documents yet. Document capture is not part of the MVP." with a muted "Phase 2" label.
12. **Activity history card:** newest first; each item "**{actor name}** · {readable action}" with "{role} · {from} → {to}" and the time below. Reuses the current mapping helpers.
13. **Decision record sheet (`components/case/decision-record-sheet.tsx`, client):** shadcn `Sheet` from the right, title "Decision record · {id}", description "Immutable. Every input, version and outcome is stored so the decision can be reproduced." Body: a mono key = value list: decision_id, outcome, score, grade, probability_of_default, dti, rule_set, scorecard, product_config_version, each rule `id: pass/fail`, reasons (codes), triggers, recorded_at, then the full `inputSnapshot` (money formatted, raw centavos in brackets).
14. **Splitting the panels** keeps logic and tests: pure helpers stay in `lib/review.ts`, `lib/booking.ts`, `lib/decision.ts`; existing tests must still pass unchanged or be moved, not deleted.

## Risks / Trade-offs
- Moving `ReviewPanel`/`BookingPanel` internals risks breaking an action. → Task 6 re-runs the F1 and F2 flows by hand, and the existing e2e tests cover the API side.
- Two grade-tile components if `work-queues` merges second. → Noted; the follow-up refinement dedupes.
- Omitting the prototype's statement and borrower cards. → Listed as non-goals; the borrower card returns with the borrower-offer change.

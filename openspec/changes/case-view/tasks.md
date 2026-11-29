## 1. Pure helpers
- [ ] 1.1 Add `src/lib/stages.ts` `stageTrack(status, history)` per design decision 3, and `src/lib/stages.test.ts` covering every status: SUBMITTED, REFERRED, PENDING_APPROVAL, APPROVED auto-approved (Review/Approval skipped), APPROVED after referral (done), PENDING_CHECKER, DISBURSED, DECLINED by knockout (stop after Decision) and DECLINED by approver (stop after Approval)
- [ ] 1.2 Add `src/lib/case-banner.ts` (design decision 4) and tests: APPROVE, REFER with reasons, DECLINE with reasons, no decision → null
- [ ] 1.3 Add `src/lib/checks.ts` (design decision 8) and tests: Joel (Thin → warn), sanctions case (Match → bad), bureau UNAVAILABLE (Unavailable → bad), Maria (all ok), income mismatch (Mismatch → warn)
- [ ] 1.4 In `src/lib/decision.ts`, add the band constants (decline 600, approve 700, clamp 450–820) and `scorePosition(score)` → percent along the scale; test that the constants match the engine config in `packages/base/src/decisioning/engine/config.ts` (import or read it) and that 450 → 0%, 820 → 100%, 612 → its percent
- [ ] 1.5 Add `formatRecordValue` for the decision record sheet (money as pesos with raw centavos in brackets, booleans Yes/No, null "—") with tests

- [ ] 1.6 In `src/lib/types.ts`, type `DecisionRecord.inputSnapshot` (applicant facts, bureau `{status:'OK',fileType}|{status:'UNAVAILABLE'}`, product config) to match what `GET /applications/:id` returns

## 2. Header, tracker, banner
- [ ] 2.1 Add `src/components/case/case-header.tsx` (design decision 2)
- [ ] 2.2 Add `src/components/case/stage-tracker.tsx` rendering `stageTrack` (done, current, skipped and todo styles, Declined stop marker)
- [ ] 2.3 Add `src/components/case/outcome-banner.tsx`

## 3. Evidence cards (left column)
- [ ] 3.1 `decision-summary-card.tsx` (design decision 5), including the "No decision yet" state, the Triggers line, the not-scored states and the grade tile (reuse `work-queues`' tile if it is on main; otherwise add `components/case/grade-tile.tsx`)
- [ ] 3.2 `rule-results-card.tsx` (design decision 6)
- [ ] 3.3 `bureau-card.tsx` and `relationship-card.tsx` (design decision 7), side by side on `md+`
- [ ] 3.4 `checks-card.tsx` (design decision 8)
- [ ] 3.5 `review-history-card.tsx` and `loan-account-card.tsx`: move the read-only parts out of `review-panel.tsx` and `booking-panel.tsx` (design decision 9); render only when they have content

## 4. Right column
- [ ] 4.1 `next-action-card.tsx`: move the interactive parts of `ReviewPanel` and `BookingPanel` into it unchanged (same server actions, validation, errors, simulator switches); add the "No action for your role at this stage" state naming who acts next (design decision 10)
- [ ] 4.2 `documents-card.tsx` (empty state, design decision 11)
- [ ] 4.3 `activity-card.tsx`, newest first (design decision 12)
- [ ] 4.4 `decision-record-sheet.tsx` (client, shadcn Sheet, design decision 13), opened from the header button

## 5. Page and tests
- [ ] 5.1 Rewrite `src/app/cases/[id]/page.tsx` with the layout in design decision 1; delete `decision-panel.tsx` and the now-empty parts of the old panels; stop importing `Card`/`Facts` from `components/legacy` on this page
- [ ] 5.2 Add `src/app/cases/[id]/page.test.tsx`: mock `@/lib/api` with fixtures for Maria (APPROVED, auto), Joel (REFERRED), the sanctions case (DECLINED) and a bureau-outage case; render the async page with react-dom/server and assert the header content, banner text, tracker marks, "No decision yet" (a SUBMITTED fixture), the Triggers line, "Not scored" states, the rule-result icons with label/value/threshold, the Documents empty state with "Phase 2", the Checks results, and the newest-first history, covering the Scenarios in "Case header", "Stage tracker", "Decision evidence cards" and "Activity history and documents"
- [ ] 5.3 Add `src/components/case/next-action-card.test.tsx` (`// @vitest-environment jsdom`, server actions mocked): officer on REFERRED sees the recommendation form; approver on REFERRED sees "No action for your role" and "a loan officer acts next"; loan ops on APPROVED sees prepare booking
- [ ] 5.4 Add `src/components/case/decision-record-sheet.test.tsx` (jsdom): clicking the button opens the sheet showing the id, outcome, score, grade, versions and snapshot fields; the button is disabled when there is no decision
- [ ] 5.5 Make sure every existing test (`review.test.ts`, `booking.test.ts`, `decision.test.ts` and any panel tests) still passes; move tests with the code rather than deleting them

## 6. Verify
- [ ] 6.1 `pnpm --filter @wb-lending/backoffice test` and `build` pass
- [ ] 6.2 Manual, with the API and backoffice running:
  - open Maria, Joel, the sanctions case and a bureau-outage case and check the header, tracker, banner and every card;
  - run F2 end to end on the new page (officer recommends counter-offer → approver approves → loan ops prepares → supervisor checks) and F1 booking with a simulated core outage then retry;
  - open the Decision record sheet;
  - check the layout at desktop width and at 800px.
- [ ] 6.3 Add a `docs/AI_LOG.md` entry noting the cards omitted on purpose (bank statement analysis, borrower side), the dropped purpose/date of birth/product-limits facts, and any non-obvious mapping choices

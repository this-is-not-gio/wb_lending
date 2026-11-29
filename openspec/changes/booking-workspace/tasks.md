## 0. Preconditions
- [ ] 0.1 Confirm `case-view` and `application-documents` are merged into main; merge main into this branch. Stop and report if either is missing

## 1. Contracts and checklist
- [ ] 1.1 `packages/base/src/booking/booking-checklist.ts`: pure `bookingChecklist(input)` per design decision 1, with unit tests (Vitest/Jest, whichever `packages/base` uses) for every item passing/failing, missing document labels, and the checker item only when a request is `PENDING`
- [ ] 1.2 Response types for `bookingChecklist` and the workspace (design decision 4) in the backoffice `lib/types.ts`

## 2. API
- [ ] 2.1 `BookingService.prepare`: build the checklist inside the transaction and throw 422 listing failed items when not ready (design decision 2)
- [ ] 2.2 `ApplicationService.get(id, viewer)` returns `bookingChecklist`; controller passes the current user (design decision 3)
- [ ] 2.2a Update every caller of `ApplicationService.get` (case controller, review module, booking service if any) and the existing tests that call it for the new `viewer` argument
- [ ] 2.3 `BookingService.workspace()` and `GET /booking/workspace` (LOAN_OPS, LOAN_OPS_SUPERVISOR) with counts and reconciliation (design decision 4); register the controller in `booking.module.ts`

## 3. API tests
- [ ] 3.1 `apps/api/test/booking.spec.ts`: Scenario "Checklist incomplete" (approved case without a payslip, created by inserting the case through the API then detaching the payslip row in the test; assert 422 names the item, status stays `APPROVED`, no booking request). Existing prepare scenarios keep passing
- [ ] 3.2 `apps/api/test/booking-workspace.spec.ts`: Scenarios "Complete checklist", "Missing document named", "Preparer sees the checker item", "Cases in each list", "Reconciliation" (use the core banking `OUTAGE` switch for the failed case), "Other roles refused", and "Retry from exceptions" (core `OUTAGE` → confirm fails → `NORMAL` → confirm with a new key → workspace has the case in `disbursed`, not `exceptions`, exactly one loan account). and "Confirm in flight" (a CONFIRMING request with no error is in waiting for checker). Existing booking fixtures that drive a case to `APPROVED` already attach documents through `createApplicationWithDocs` (from `application-documents`); fix any that do not

## 4. Shared booking actions
- [ ] 4.1 `components/booking/booking-actions.tsx`: move the interactive booking logic out of `components/case/next-action-card.tsx` (and any remaining `booking-panel.tsx` code) unchanged, add the checklist-disabled prepare state and export `RetryButton` (design decision 5); `next-action-card.tsx` renders it
- [ ] 4.2 Move existing booking UI tests to `components/booking/booking-actions.test.tsx`; the existing "Booked case page" test keeps passing (moved with the code or left on the case page); add Scenario "Same actions on case page and booking screen" (both render prepare with the same disabled state for the same props)

## 5. Screens
- [ ] 5.1 `lib/api.ts` `getBookingWorkspace()`; `lib/nav.ts` group and icons with `isActive` fix (design decision 9); update `app-sidebar.tsx` to render groups
- [ ] 5.2 `components/booking/case-summary-card.tsx` and `checklist-card.tsx` (design decision 6)
- [ ] 5.3 `app/booking/page.tsx` (design decision 6)
- [ ] 5.4 `app/booking/exceptions/page.tsx` (design decision 7)
- [ ] 5.5 `app/disbursements/page.tsx` (design decision 8)

## 6. UI tests (Vitest, jsdom, API and server actions mocked)
- [ ] 6.1 `lib/nav.test.ts` / `app-sidebar.test.tsx`: Scenario "Group by role" and `isActive` for `/booking` vs `/booking/exceptions`
- [ ] 6.2 `app/booking/page.test.tsx`: Scenarios "Loan ops selects a case", "Checklist blocks prepare", "Supervisor checks from the workspace", "Nothing to book"
- [ ] 6.3 `app/booking/exceptions/page.test.tsx`: Scenario "No exceptions" and Retry calls the confirm action with a new key; `app/disbursements/page.test.tsx`: Scenario "Disbursed loan listed"

## 7. Verify
- [ ] 7.1 `pnpm test` and `pnpm build` pass
- [ ] 7.2 Manual with API and backoffice running: F1 Maria from the booking screen (Marco prepares, Ella confirms); F2 Joel; core banking `OUTAGE` → case appears in Booking exceptions → switch `NORMAL` → Retry → appears in Disbursements with one account; Paolo and Rina do not see the group and get 403 on `/booking/workspace`. (manual check of Scenario "Retry from exceptions"; automated in 3.2)
- [ ] 7.3 `docs/AI_LOG.md`: checklist enforced in the backend, KYC/payout items dropped for lack of data; `docs/CONTEXT.md` Assumptions: "disbursed today" uses Asia/Manila; booking checklist items

# Tasks

## 1. Pure contact rules
- [x] 1.1 `collections/contact-rules.ts`: `CONTACT_WINDOW`, `DAILY_CONTACT_LIMIT = 3`, `manilaTime()`, `contactRules({ now, contactsToday, dpd })` checking in the order NOT_DELINQUENT → CONTACT_HOURS → CONTACT_LIMIT; `CALL`/`SMS` outcome table and `contactSummary()`
- [x] 1.2 Unit tests: 08:00 and 19:59 allowed; 07:59 and 20:00 blocked (use UTC instants around the Manila rollover); 3 contacts blocks with CONTACT_LIMIT and 2 does not; DPD 0 gives NOT_DELINQUENT ahead of the other reasons; outcome/channel matrix

## 2. API
- [x] 2.1 `CollectionsService.account(id)`: summary fields computed by the same rules as the queue, installments, history newest first with actor name, and `contactRules` as of the business clock; 404 problem when unknown
- [x] 2.2 `CollectionsService.logContact(id, actorId, body)`: in a transaction, lock the `loan_account` row, count today's activities in Manila, apply `contactRules`, then insert or throw `ProblemException(422, '/problems/contact-hours' | '/problems/contact-limit' | '/problems/not-delinquent')`
- [x] 2.3 `GET /collections/accounts/:id` and `POST /collections/accounts/:id/contacts` on `CollectionsController` (class-level `@Roles(Role.COLLECTIONS)`); controller validation gives 400 for a bad channel, outcome or note; 201 on create
- [x] 2.4 Seed: `seedEdwinContacts` (idempotent; three manual contacts on the seed date at 09:00, 10:00 and 11:00 Manila), called from `apps/api/src/cli/seed.ts` after `seedCollections`

## 3. e2e tests (`apps/api/test/collection-contacts.spec.ts`)
- [x] 3.1 The view shows Teresa at 34 DPD in 31-60, installment 1 paid, and the automated SMS in the history; unknown id gives 404 with problem details; loan officer and approver get 403
- [x] 3.2 A call logged at 10:00 is returned first in the history with Jun Ramos as actor; SMS with SPOKE, channel VISIT and a 501-character note each give 400 and nothing stored; a loan officer POST gives 403 and nothing stored
- [x] 3.3 Hours edges 08:00/19:59 accepted and 07:59/20:00 refused with `/problems/contact-hours` (each edge on its own delinquent test loan created in the test, with no contacts that day, so the result does not depend on test order, Edwin's seed or 3.2); at 21:15 the view reports `CONTACT_HOURS`
- [x] 3.4 Edwin's 4th contact on the seed date gives 422 `/problems/contact-limit` with the count unchanged; next day at 09:00 gives 201; 1 automated + 2 manual then gives 422 limit
- [x] 3.5 A current loan (nothing due): POST gives 422 `/problems/not-delinquent`; GET shows DPD 0, bucket and next action null, and blockedReason NOT_DELINQUENT
- [x] 3.6 A direct UPDATE or DELETE on `collection_activity` is refused by the trigger
- [x] 3.7 Reset the clock in `afterEach`; keep the C1 suite green (Teresa's latest activity and summary unchanged)

## 4. Backoffice
- [x] 4.1 Types and API client: `CollectionAccountView`, `ContactRules`, `getCollectionAccount(id)`, `logCollectionContact(id, body)`
- [x] 4.2 The queue's borrower cell links to `/collections/[loanId]`; update the page test to assert the link for Teresa
- [x] 4.3 `/collections/[loanId]/page.tsx`: header, schedule table, history list (Automated badge on automated rows), rules panel with the plain-language reason
- [x] 4.4 `LogContactForm` client component plus a server action: outcomes filtered by channel; disabled when `allowedNow` is false; shows the API's refusal detail inline; `revalidatePath` on success
- [x] 4.5 Component tests: CONTACT_LIMIT renders "Daily limit reached (3 of 3)", with n taken from `contactsToday`, with the button disabled; the history shows an Automated badge; changing the channel to SMS limits the outcomes to SMS_SENT

## 5. Docs and verification
- [x] 5.1 CONTEXT.md assumptions: contact window 08:00–20:00 Manila (half-open), limit 3 per loan per Manila day including automated reminders; refused contacts not stored; Edwin's seeded contacts are tied to the seed date
- [x] 5.2 `docs/AI_LOG.md` entry for the decision to reuse `collection_activity` instead of the epic's `collection_contact` table, and for any corrections made during the build
- [x] 5.3 `pnpm lint`, `pnpm test`, the backoffice tsc check and the API e2e suite all pass

## Workflow follow-up
- proposal-verifier → apply (builder worktree) → spec-review → code-review → archive → draft PR

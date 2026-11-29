## 0. Preconditions
- [ ] 0.1 Confirm `integrations-console` is merged into main (registry, `AdminService.setMode`, `CallRecorder`, `ServiceUnavailableError.kind`) and merge main into this branch. Stop and report if it is not

## 1. Contracts and simulator
- [ ] 1.1 `packages/contracts`: `AmlScreening`, `ScreeningResult`; export them
- [ ] 1.2 `packages/base/src/screening/screening.simulator.ts`: `ScreeningSimulator`, `AML_SCREENING` token, `screeningTimeoutMs`, `fetchScreeningResult` (design decisions 1–3)
- [ ] 1.3 Unit tests (`screening.simulator.spec.ts`): Scenarios "Match returned", "No match returned", "Outage", "Timeout bounded" (300 ms bound, 300–800 ms), "Default mode", and that an unexpected error is rethrown

## 2. Engine
- [ ] 2.1 `engine/types.ts` optional `screening`; `engine/reason-codes.ts` `AML_UNAVAILABLE`
- [ ] 2.2 `engine/decide.ts`: omit the sanctions knockout when unavailable, add the `screening` referral rule only when `input.screening` is present (design decision 5); `ApplicantFacts.sanctionsMatch` becomes `boolean | null`
- [ ] 2.3 `decide.spec.ts`: Scenarios "Outage on a clean applicant", "Outage does not mask another knockout", "Outage with a low score", "Both services unavailable", "Sanctions match still declines", plus a property test that unavailable screening never yields `APPROVE`; all existing fixtures still pass unchanged, and replaying a stored old-shape snapshot (no `screening` field) through `decide()` deep-equals its stored result (the "Reproducible" and "Replay from snapshot" scenarios)

## 3. Service and API
- [ ] 3.1 `DecisioningService.decide`: call screening in parallel with the bureau, wrap both in `CallRecorder.record`, build the input per design decision 4; test that an unexpected error from either call rejects `decide()` and stores no record
- [ ] 3.2 `ScreeningController` `GET/PUT /simulators/aml-screening` (TENANT_ADMIN, through `AdminService.setMode`); register the provider and the registry descriptor (design decision 7); `AML_SCREENING_MODE` in `.env.example` and README env table
- [ ] 3.3 `apps/api/test/aml-screening.spec.ts`: Scenarios "Leo sets outage", "Other roles refused", "Unknown mode", "Listed with fallback", "Outage logged", "Snapshot records the screening result" (and an old-shaped record is read as available), plus end to end: Leo sets `OUTAGE`, Paolo submits Maria → `REFERRED` with `AML_UNAVAILABLE`, history row written; restore → a new submission is auto-approved as before
- [ ] 3.4 Existing `decisioning.spec.ts`, `credit-decision` and the `integrations-console` e2e tests still pass (that spec must not assert an exact adapter count); seeded cases are unchanged (check `AML_SCREENING_MODE` is unset in test setup)

## 4. Backoffice
- [ ] 4.1 `lib/decision.ts` and `lib/checks.ts` (read `inputSnapshot.screening.status`): label for the `screening` rule, sanctions row "Unavailable" when the snapshot says so, reason text; types for the optional `screening` field
- [ ] 4.2 Checks table and rule results show the unavailable state (design decision 8); no new colours
- [ ] 4.3 `decision.test.ts` and the Checks table test: Scenarios "Screening outage" (banner, reason, "Unavailable" check) and the existing sanctions "Match" scenario
- [ ] 4.4 Integrations screen test: Scenario "Banner on the screen" with a fixture row for `aml-screening`

## 5. Verify
- [ ] 5.1 `pnpm test` and `pnpm build` pass
- [ ] 5.2 Manual with `pnpm preview`: Leo sets AML screening to Outage → banner appears; Paolo submits Maria → referred "AML screening unavailable", call log shows an `aml-screening` `OUTAGE` row; restore → Maria approves as before; Carlos Mendoza still declines for sanctions
- [ ] 5.3 `docs/CONTEXT.md`: tick the KYC/AML service item, note e-sign stays with C3, record the fallback rule and the "no re-screening" limitation; `docs/AI_LOG.md`: why an outage refers rather than declines, and why a low score still declines

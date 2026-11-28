# ADR 0001 — Engineering rules

Status: accepted. Cite rules by number in reviews and PRs.

- **R1** Money is integer centavos in DB, domain and API. No floats; `decimal.js` only for intermediate interest math, rounded per R2.
- **R2** Schedule total must equal principal + interest. Rounding remainder goes to the last installment.
- **R3** All authorization, authority limits and maker-checker run in the backend.
- **R4** Decision records are append-only and store inputs snapshot + rule-set/scorecard versions.
- **R5** Booking/disbursement are idempotent via idempotency key.
- **R6** External services are ports in `packages/contracts` with failure injection; no real provider calls.
- **R7** Every state change writes an activity-history row.
- **R8** Errors use RFC 9457 problem-details bodies.
- **R9** No secrets, tokens or personal data in logs.

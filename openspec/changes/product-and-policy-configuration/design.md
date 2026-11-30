# Design: product-and-policy-configuration

## Context
- `product` (packages/base/src/catalog/product.entity.ts) is one mutable row per product with `configVersion` 'v6'; `application.product_id` FKs it.
- `decide(input, rules = RULE_SET_V4, card = PL_SCORE_3_2, bands = PL_BANDS)` is pure; `DecisioningService` calls it with defaults and passes `product.autoApproveLimitCentavos`/`configVersion` via `DecisionInput.product`.
- `admin_audit` is the append-only config audit table used by tenant settings (DB rejects UPDATE/DELETE); `/admin/audit` screen already lists it.
- Only one `TENANT_ADMIN` is seeded, so maker-checker needs a second configuration user.

## Decisions

### D1. Versions in their own tables; `product` stays as the published projection
- `product_version` (uuid id, `product_code`, `version` int, `status`, all config fields, `rule_set_version` varchar, `decline_below`, `approve_from`, `author_id/name`, `reviewer_id/name`, `review_note`, timestamps). Partial unique indexes: one `PUBLISHED` per code; one `DRAFT|IN_REVIEW` per code; unique (code, version).
- On publish, in one transaction: old published → `SUPERSEDED`, new → `PUBLISHED`, and the `product` row is upserted from it (`configVersion = 'v'+version`, plus new columns `name`, `core_product_ref`, `decline_below`, `approve_from`, `rule_set_version`, `current_version_id`). A brand-new product gets its `product` row only at first publish, so `GET /products` and application FKs never see unpublished products without any filter changes.
- Why: avoids rewriting every reader of `Product` (applications, drafts, intake, portal, documents) under deadline. Alternative (all readers join versions) rejected as too wide.

### D2. Rule sets
- `rule_set_version` (version int, status, `min_age`, `max_age`, `dti_cap_bp`, `income_mismatch_pct`, `dti_proxy_grade`, `referrals` jsonb `{dti,mismatch,thin,limit: boolean}`, author/reviewer, timestamps). Multiple `PUBLISHED` allowed; one open draft. "Superseded" not used for rule sets (products pin them); a published rule set is never edited.
- Engine: `RuleSet` gains optional `referrals?: Partial<Record<'dti'|'mismatch'|'thin'|'limit', boolean>>` (missing = active), so `RULE_SET_V4` and all existing engine tests are unchanged. A disabled referral emits `{ passed: true, threshold: 'disabled' }`. Knockouts have no toggle in the type at all.
- `Bands` come from the product version. `PL_BANDS`/`RULE_SET_V4` constants remain as seed source and test fixtures.

### D3. Pinning
- Add `application.product_version_id uuid NOT NULL` (FK product_version), set from `product.current_version_id` inside the create transaction (also draft submission, intake, portal paths — all go through `ApplicationService` create; verify each). Migration backfills existing rows to PL v6.
- `DecisioningService.decide` loads `app.productVersion` + its `rule_set_version` row, maps to `RuleSet`/`Bands`, and passes `configVersion = 'v'+version` and the pinned auto-approval limit. Re-run reproducibility: the record already stores versions; versions are immutable, so look-up by version reproduces.
- Validation of amount/tenor at create uses the published version (same values as the projection).

### D4. Maker-checker + state machine (shared helper)
`DRAFT --submit(author)--> IN_REVIEW --approve(≠author)--> PUBLISHED`; `IN_REVIEW --return(≠author)--> DRAFT`; `DRAFT --discard(author)--> DISCARDED`. Edits only in `DRAFT` and only by the author (others 403). Self-approve/return → 403 (`ForbiddenException`, problem-details). Wrong state → 409. One generic `transitionConfig()` used by both entities, each step inserting `admin_audit` (action, target `PL v7` / `rule set v5`, from/to status) in the same transaction. Validation (pure functions `validateProductDraft`, `validateRuleSet`) runs on save, submit and publish; publish also re-checks the referenced rule set is `PUBLISHED`.

### D5. Roles
`Role.CREDIT_RISK`, seeded Celia Ortiz, deny-by-default in `RolesGuard` exactly like `TENANT_ADMIN` (add to the deny-by-default set). Config writes: `@Roles(TENANT_ADMIN, CREDIT_RISK)`; reads add `COMPLIANCE`. CREDIT_RISK lands on `/admin/products`; admin nav shows Products and Policies to these three roles (and hides tenant/users/integrations from CREDIT_RISK).

### D6. API (`/config`, Nest `ConfigurationController` in new `packages/base/src/configuration/` module)
- `GET /config/products` · `GET /config/products/:code` (published + draft + history)
- `POST /config/products` (new product → draft v1) · `POST /config/products/:code/drafts`
- `PATCH /config/product-versions/:id` · `POST /config/product-versions/:id/{submit|approve|return|discard}`
- `GET /config/rule-sets` · `GET /config/rule-sets/:version` · `POST /config/rule-sets/drafts` · `PATCH /config/rule-set-versions/:id` · `POST /config/rule-set-versions/:id/{submit|approve|return|discard}`
Money in centavos; DTOs with class-validator (integers); 422 for business validation per existing problem-details convention.

### D7. Backoffice
`app/admin/products/page.tsx` (table), `app/admin/products/[code]/page.tsx` (tabs Overview / Amounts and limits / Decision policy / Documents / Versions + action bar), `app/admin/products/new/page.tsx`, `app/admin/policies/page.tsx` + `[version]`. Server actions in `actions.ts`; peso input converted to centavos at the edge with integer math (no floats). Disabled-with-reason buttons mirror backend rules.

## Risks / trade-offs
- Projection drift between `product` and published version → only written inside publish transaction; test asserts equality after publish.
- Migration on existing data: backfill must create PL v6 + rule set v4 rows before the NOT NULL column. Use migration slot `1766200000000`.
- Scope risk (deadline): fallback is policies screen read-only (backend still complete).

## Migration
`1766200000000-ProductPolicyConfig`: create tables + indexes; insert rule set v4 (PUBLISHED); insert product_version for each existing product from its row (status PUBLISHED, version parsed from config_version, rule set 4, bands 600/700); add new product columns; add `application.product_version_id`, backfill, set NOT NULL. Seed updated to the same values and Celia Ortiz.

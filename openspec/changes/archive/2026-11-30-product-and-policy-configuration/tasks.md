# Tasks: product-and-policy-configuration

## 1. Contracts and types
- [x] 1.1 Add `Role.CREDIT_RISK` (packages/core) and treat it as deny-by-default in `RolesGuard`; seed Celia Ortiz (credit risk manager)
- [x] 1.2 Extend engine `RuleSet` with optional `referrals` toggles; disabled referral → `passed: true, threshold: 'disabled'`; knockouts untouched
- [x] 1.3 Shared types for `ProductVersion`/`RuleSetVersion` DTOs and statuses (backoffice `lib/types.ts` too)

## 2. Persistence
- [x] 2.1 Entities `product_version`, `rule_set_version`; new `product` columns; `application.product_version_id`
- [x] 2.2 Migration `1766200000000-ProductPolicyConfig` with backfill (rule set v4, PL v6, existing applications) and partial unique indexes
- [x] 2.3 Seed updated (rule set v4, PL v6 version, Celia Ortiz); `pnpm` seed works on a fresh UTF8 DB

## 3. Configuration service and API
- [x] 3.1 Pure validators `validateProductDraft`, `validateRuleSet`
- [x] 3.2 Generic maker-checker transition helper writing `admin_audit` in the same transaction
- [x] 3.3 Product endpoints (list, detail, new product, draft, patch, submit/approve/return/discard); publish upserts `product` projection
- [x] 3.4 Rule-set endpoints (list, detail, draft, patch, submit/approve/return/discard)
- [x] 3.5 Role decorators: writes TENANT_ADMIN+CREDIT_RISK, reads +COMPLIANCE

## 4. Pinning and decisioning
- [x] 4.1 Pin `product_version_id` on every application-creation path (officer create, draft submit, intake, portal)
- [x] 4.2 `DecisioningService` loads pinned version + rule set, passes RuleSet/Bands/limit/configVersion to `decide`

## 5. Tests (API, packages/base specs)
- [x] 5.1 Seeded product has published v6 / rule set v4; published versions are immutable (409)
- [x] 5.2 Create/edit draft; only one open draft (409); author-only edit/discard
- [x] 5.3 New product: draft v1 not in `GET /products`; duplicate code 409; after publish usable for an application
- [x] 5.4 Product validation: auto > max, min > max, tenor, inverted/out-of-range bands, unpublished rule set (422)
- [x] 5.5 Maker-checker: second user publishes (v6 superseded, projection updated); author approve → 403; return → DRAFT
- [x] 5.6 Access: loan officer and approver 403 on product and rule-set routes; compliance reads, write 403
- [x] 5.7 Audit rows for each step (product and rule set), with from → to
- [x] 5.8 Rule sets: seeded v4; knockout disable 422; invalid ages, DTI cap outside 1–10000 bp, mismatch outside 1–100 → 422; author self-approve 403; publishing v5 leaves PL on v4
- [x] 5.9 Product adopts rule set v5 → decision records show v5
- [x] 5.10 Decisioning regression: F1/F2/F6 identical outcomes, scores, rule results, reasons, versions v4/v6
- [x] 5.11 In-flight pinning: app on v6 decided after v7 publish uses v6 limit and records v6
- [x] 5.12 Disabled `thin` referral: recorded passed/"disabled", no thin-file referral (engine unit test + service test)
- [x] 5.13 Applications: new limits apply after v7 publish; unpublished product 422
- [x] 5.14 CREDIT_RISK: identity shows role; `GET /applications` and `GET /products` 403; Leo still 403 and Paolo still 200 on `GET /products` (modified staff-access requirement)
- [x] 5.15 Published rule set edit/discard → 409
- [x] 5.16 Existing PL v6 credit-decision scenarios (₱300,000 limit) still pass unchanged

## 6. Backoffice UI
- [x] 6.1 Admin nav: Products, Policies for TENANT_ADMIN/CREDIT_RISK/COMPLIANCE; CREDIT_RISK lands on Products
- [x] 6.2 `/admin/products` list with draft badge
- [x] 6.3 `/admin/products/[code]` tabs + action bar (create draft, save, discard, submit, approve, return) with disabled-with-reason; server field errors inline
- [x] 6.4 `/admin/products/new` form (peso → centavos integer conversion)
- [x] 6.5 `/admin/policies` list + detail/draft editor with locked knockout toggles (fallback: read-only)
- [x] 6.6 Component tests: own-submission approve disabled with reason; knockout toggles locked; peso→centavos conversion; CREDIT_RISK lands on `/admin/products` and nav shows only Products and Policies

## 7. Docs
- [x] 7.1 CONTEXT.md assumptions: CREDIT_RISK role and update the deny-by-default note (line ~127) to name it; knockouts not configurable; rule set adoption via product version; pinning; credit-decision ₱300,000 scenarios hold for pinned PL v6; a configurable maximum above ₱1,000,000 makes an approver authority breach reachable (update line ~138)
- [x] 7.2 AI_LOG.md entry; README configuration section
- [x] 7.3 Full test suite green before PR

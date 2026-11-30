# Proposal: product-and-policy-configuration

## Why

Loan products and the credit policy are code constants today (`Product` seed row, `RULE_SET_V4`, `PL_BANDS`). The PRD's configuration area (Configuration → Products, Decisioning; LND-DEC-005 per-product bands, LND-DEC-006 referral triggers) expects a tenant to configure products and policy without a release, under maker-checker, with versions pinned to every decision. This is the last open tenant-administration item.

## What Changes

- **Versioned policy rule sets.** Rule sets move from code to the database, seeded with v4 exactly as today. A draft can change the age range, DTI cap and income-mismatch threshold, and switch each *referral* rule on or off. Knockout rules (age, sanctions, default) are always on: "hard policy rules, always first, not overridable".
- **Versioned loan products.** Each product version holds name, core-banking product reference, amount and tenor limits, auto-approval limit, required documents, decision bands (decline-below / approve-from) and the **published rule-set version it uses**. This is how policy relates to a product: a new rule set changes nothing until a product version adopts it.
- **Create a new loan product** through the same draft flow; it becomes usable for applications only once published.
- **Maker-checker for all configuration:** draft → submit for review → a *different* user approves and publishes (or returns it). Only one draft per product / per rule set at a time. Every step writes an `admin_audit` row (actor, action, from → to, timestamp).
- **Pinning:** an application records the product version it was created on. Decisioning loads that version's bands, auto-approval limit and rule set instead of the constants. Publishing never changes in-flight applications. The decision record keeps storing rule-set, scorecard and product-config versions.
- **New role `CREDIT_RISK`** (seeded: Celia Ortiz, credit risk manager) so there are two configuration users for maker-checker (with Leo Santiago, `TENANT_ADMIN`). Deny-by-default like `TENANT_ADMIN`. Compliance reads configuration, cannot change it.
- **Backoffice screens:** `/admin/products` (list, detail with version history, draft editor, New product form) and `/admin/policies` (rule-set versions, draft editor).

### Out of scope
Approval matrix / authority configuration, pricing grid, form-field rules, workflow editing, pre-approved offer campaigns, config export/import, custom rule builder, scorecard editing (stays PL-Score 3.2), retiring/hiding products, multi-tenancy.

## Capabilities

### New Capabilities
- `product-configuration`: versioned loan products, new-product creation, draft/review/publish maker-checker, validation, version pinning on applications.
- `policy-configuration`: versioned policy rule sets, editable thresholds and referral toggles, maker-checker publish, link from product versions.

### Modified Capabilities
- `automated-decisioning`: the decision uses the application's pinned product version (bands, auto-approval limit, rule set) instead of fixed constants.
- `loan-application`: an application is validated against, and pinned to, the product's current published version; unpublished products cannot be applied for.
- `staff-access`: new `CREDIT_RISK` role and seeded user.

## Impact

- **packages/core:** `Role.CREDIT_RISK`.
- **packages/base:** new `config` module (entities `product_version`, `rule_set_version`; service; controller); `catalog/product.entity` becomes the published projection; `decisioning.service` + `engine/config.ts`/`decide.ts` (rule set gains referral toggles, engine stays pure); `application` creation pins `product_version_id`; seed; migration `1766200000000-ProductPolicyConfig` (backfills PL v6 / rule set v4 and existing applications).
- **apps/backoffice:** `/admin/products`, `/admin/policies`, admin nav, server actions, API client types.
- **API:** `GET/POST /config/products…`, `GET/POST /config/rule-sets…` (see design). `GET /products` unchanged in shape.
- **Docs:** CONTEXT.md assumptions, AI_LOG.md entry.

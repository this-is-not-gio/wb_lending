import { randomUUID } from 'crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { type AuthUser, UnprocessableProblem } from '@wb-lending/core';
import { Product } from '../catalog/product.entity';
import { ALL_REFERRALS_ACTIVE, type ConfigAction, OPEN_STATUSES, type ProductFields, type RuleSetFields } from './config-types';
import { ConfigRowDto, toProductDto, toRuleSetDto } from './configuration.dto';
import { assertEditable, auditAction, auditConfig, transitionConfig } from './maker-checker';
import { versionLabel } from './mappers';
import { ProductVersion } from './product-version.entity';
import { RuleSetVersion } from './rule-set-version.entity';
import { CODE_PATTERN, validateProductDraft, validateRuleSet } from './validators';

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === '23505';
const productLabel = (v: Pick<ProductVersion, 'productCode' | 'version'>) => `${v.productCode} ${versionLabel(v.version)}`;
const ruleSetLabel = (v: Pick<RuleSetVersion, 'version'>) => `rule set ${versionLabel(v.version)}`;

const PRODUCT_KEYS = [
  'name', 'coreProductRef', 'minAmountCentavos', 'maxAmountCentavos', 'minTenorMonths', 'maxTenorMonths',
  'autoApproveLimitCentavos', 'requiredDocuments', 'declineBelow', 'approveFrom', 'ruleSetVersion',
] as const satisfies readonly (keyof ProductFields)[];
const RULE_SET_KEYS = ['minAge', 'maxAge', 'dtiCapBasisPoints', 'incomeMismatchPct', 'dtiProxyGrade'] as const satisfies readonly (keyof RuleSetFields)[];

function productFieldsOf(v: ProductVersion | ProductFields): ProductFields {
  return Object.fromEntries(PRODUCT_KEYS.map((k) => [k, v[k]])) as unknown as ProductFields;
}

@Injectable()
export class ConfigurationService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  // ---- products ---------------------------------------------------------------------------------------------

  async listProducts(): Promise<ConfigRowDto[]> {
    const rows = await this.ds.getRepository(ProductVersion).find({ order: { productCode: 'ASC', version: 'DESC' } });
    const codes = [...new Set(rows.map((r) => r.productCode))];
    return codes.map((code) => this.summarise(code, rows.filter((r) => r.productCode === code)));
  }

  async getProduct(code: string) {
    const rows = await this.ds.getRepository(ProductVersion).find({ where: { productCode: code }, order: { version: 'DESC' } });
    if (!rows.length) throw new NotFoundException(`Product ${code} was not found.`);
    return { ...this.summarise(code, rows), versions: rows.map(toProductDto) };
  }

  private summarise(code: string, rows: ProductVersion[]): ConfigRowDto {
    const published = rows.find((r) => r.status === 'PUBLISHED') ?? null;
    const draft = rows.find((r) => OPEN_STATUSES.includes(r.status)) ?? null;
    return {
      code,
      name: (published ?? draft ?? rows[0]).name,
      published: published ? toProductDto(published) : null,
      draft: draft ? toProductDto(draft) : null,
    };
  }

  /** A new product: unique code, draft v1. It gets a `product` row (and so appears in GET /products) only when published. */
  async createProduct(code: unknown, fields: Partial<ProductFields>, actor: AuthUser) {
    if (typeof code !== 'string' || !CODE_PATTERN.test(code)) {
      throw new UnprocessableProblem('Product code is not valid.', ['code must be 2 to 10 uppercase letters or digits']);
    }
    const complete = await this.completeProductFields(fields);
    try {
      const saved = await this.ds.transaction(async (m) => {
        if (await m.getRepository(ProductVersion).existsBy({ productCode: code })) {
          throw new ConflictException(`Product code ${code} is already in use.`);
        }
        const row = m.create(ProductVersion, { ...complete, productCode: code, version: 1, status: 'DRAFT', ...this.authored(actor) });
        const created = await m.save(row);
        await auditConfig(m, actor, auditAction('Created', 'product'), productLabel(created), null, 'DRAFT');
        return created;
      });
      return toProductDto(saved);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException(`Product code ${code} is already in use.`);
      throw e;
    }
  }

  /** Next draft of an existing product, prefilled from its published version. One open draft at a time (409). */
  async createProductDraft(code: string, actor: AuthUser) {
    try {
      const saved = await this.ds.transaction(async (m) => {
        const rows = await m.getRepository(ProductVersion).find({ where: { productCode: code }, order: { version: 'DESC' } });
        if (!rows.length) throw new NotFoundException(`Product ${code} was not found.`);
        if (rows.some((r) => OPEN_STATUSES.includes(r.status))) {
          throw new ConflictException(`Product ${code} already has an open draft.`);
        }
        const base = rows.find((r) => r.status === 'PUBLISHED') ?? rows[0];
        const row = m.create(ProductVersion, {
          ...productFieldsOf(base),
          productCode: code,
          version: rows[0].version + 1,
          status: 'DRAFT',
          ...this.authored(actor),
        });
        const created = await m.save(row);
        await auditConfig(m, actor, auditAction('Created', 'product'), productLabel(created), null, 'DRAFT');
        return created;
      });
      return toProductDto(saved);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException(`Product ${code} already has an open draft.`);
      throw e;
    }
  }

  async editProductVersion(id: string, patch: Partial<ProductFields>, actor: AuthUser) {
    const saved = await this.ds.transaction(async (m) => {
      const row = await this.lockProduct(m, id);
      assertEditable(row, actor, productLabel(row));
      const merged: ProductFields = { ...productFieldsOf(row), ...pick(patch, PRODUCT_KEYS) };
      await this.assertProductValid(m, merged);
      Object.assign(row, merged);
      const updated = await m.save(row);
      await auditConfig(m, actor, auditAction('Edited', 'product'), productLabel(updated), 'DRAFT', 'DRAFT');
      return updated;
    });
    return toProductDto(saved);
  }

  async transitionProduct(id: string, action: ConfigAction, note: string | null, actor: AuthUser) {
    const saved = await this.ds.transaction(async (m) => {
      const row = await this.lockProduct(m, id);
      return transitionConfig(m, row, action, actor, 'product', productLabel(row), note, {
        validate: () => this.assertProductValid(m, productFieldsOf(row)),
        beforePublish: () => this.publishProduct(m, row),
      });
    });
    return toProductDto(saved);
  }

  /** Supersede the old published version and project the new one onto `product`, in the publish transaction. */
  private async publishProduct(m: EntityManager, row: ProductVersion): Promise<void> {
    await m.getRepository(ProductVersion).update({ productCode: row.productCode, status: 'PUBLISHED' }, { status: 'SUPERSEDED' });
    // The publishing row is saved as PUBLISHED by the caller right after; the projection points at it.
    const existing = await m.getRepository(Product).findOneBy({ code: row.productCode });
    await m.getRepository(Product).save(
      m.create(Product, {
        id: existing?.id ?? randomUUID(),
        code: row.productCode,
        name: row.name,
        minAmountCentavos: row.minAmountCentavos,
        maxAmountCentavos: row.maxAmountCentavos,
        minTenorMonths: row.minTenorMonths,
        maxTenorMonths: row.maxTenorMonths,
        autoApproveLimitCentavos: row.autoApproveLimitCentavos,
        configVersion: versionLabel(row.version),
        requiredDocuments: row.requiredDocuments,
        coreProductRef: row.coreProductRef,
        declineBelow: row.declineBelow,
        approveFrom: row.approveFrom,
        ruleSetVersion: row.ruleSetVersion,
        currentVersionId: row.id,
      }),
    );
  }

  private async lockProduct(m: EntityManager, id: string): Promise<ProductVersion> {
    const row = await m.getRepository(ProductVersion).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!row) throw new NotFoundException(`Product version ${id} was not found.`);
    return row;
  }

  private async assertProductValid(m: EntityManager, fields: ProductFields): Promise<void> {
    const published = await m.getRepository(RuleSetVersion).find({ where: { status: 'PUBLISHED' }, select: { version: true } });
    const errors = validateProductDraft(fields, new Set(published.map((r) => r.version)));
    if (errors.length) throw new UnprocessableProblem('The product configuration is not valid.', errors);
  }

  /** A new product needs every field; the checks run again on the stored values. */
  private async completeProductFields(fields: Partial<ProductFields>): Promise<ProductFields> {
    const full = { requiredDocuments: [], ...pick(fields, PRODUCT_KEYS) } as ProductFields;
    const published = await this.ds.getRepository(RuleSetVersion).find({ where: { status: 'PUBLISHED' }, select: { version: true } });
    const errors = validateProductDraft(full, new Set(published.map((r) => r.version)));
    if (errors.length) throw new UnprocessableProblem('The product configuration is not valid.', errors);
    return full;
  }

  // ---- rule sets --------------------------------------------------------------------------------------------

  async listRuleSets() {
    const [rows, products] = await Promise.all([
      this.ds.getRepository(RuleSetVersion).find({ order: { version: 'DESC' } }),
      this.ds.getRepository(ProductVersion).find({ where: { status: 'PUBLISHED' } }),
    ]);
    return rows.map((r) => toRuleSetDto(r, products.filter((p) => p.ruleSetVersion === r.version).map((p) => p.productCode)));
  }

  async getRuleSet(version: number) {
    const row = await this.ds.getRepository(RuleSetVersion).findOneBy({ version });
    if (!row) throw new NotFoundException(`Rule set v${version} was not found.`);
    const products = await this.ds.getRepository(ProductVersion).find({ where: { status: 'PUBLISHED', ruleSetVersion: version } });
    return toRuleSetDto(row, products.map((p) => p.productCode));
  }

  /** Next rule-set draft, prefilled from the latest published version. One open draft at a time (409). */
  async createRuleSetDraft(actor: AuthUser) {
    try {
      const saved = await this.ds.transaction(async (m) => {
        const rows = await m.getRepository(RuleSetVersion).find({ order: { version: 'DESC' } });
        if (rows.some((r) => OPEN_STATUSES.includes(r.status))) throw new ConflictException('A rule set draft is already open.');
        const base = rows.find((r) => r.status === 'PUBLISHED');
        const row = m.create(RuleSetVersion, {
          minAge: base?.minAge ?? 21,
          maxAge: base?.maxAge ?? 65,
          dtiCapBasisPoints: base?.dtiCapBasisPoints ?? 4000,
          incomeMismatchPct: base?.incomeMismatchPct ?? 15,
          dtiProxyGrade: base?.dtiProxyGrade ?? 'C',
          referrals: { ...(base?.referrals ?? ALL_REFERRALS_ACTIVE) },
          version: (rows[0]?.version ?? 0) + 1,
          status: 'DRAFT',
          ...this.authored(actor),
        });
        const created = await m.save(row);
        await auditConfig(m, actor, auditAction('Created', 'rule set'), ruleSetLabel(created), null, 'DRAFT');
        return created;
      });
      return toRuleSetDto(saved, []);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('A rule set draft is already open.');
      throw e;
    }
  }

  async editRuleSetVersion(id: string, patch: Partial<Omit<RuleSetFields, 'referrals'>> & { referrals?: Record<string, unknown> }, actor: AuthUser) {
    const saved = await this.ds.transaction(async (m) => {
      const row = await this.lockRuleSet(m, id);
      assertEditable(row, actor, ruleSetLabel(row));
      const merged: RuleSetFields = {
        ...ruleSetFieldsOf(row),
        ...pick(patch, RULE_SET_KEYS),
        // Toggles merge over the stored ones; a knockout key (or any unknown key) is kept so validation refuses it.
        referrals: { ...row.referrals, ...(patch.referrals ?? {}) } as RuleSetFields['referrals'],
      };
      const errors = validateRuleSet(merged);
      if (errors.length) throw new UnprocessableProblem('The rule set is not valid.', errors);
      Object.assign(row, merged);
      const updated = await m.save(row);
      await auditConfig(m, actor, auditAction('Edited', 'rule set'), ruleSetLabel(updated), 'DRAFT', 'DRAFT');
      return updated;
    });
    return toRuleSetDto(saved, []);
  }

  async transitionRuleSet(id: string, action: ConfigAction, note: string | null, actor: AuthUser) {
    const saved = await this.ds.transaction(async (m) => {
      const row = await this.lockRuleSet(m, id);
      return transitionConfig(m, row, action, actor, 'rule set', ruleSetLabel(row), note, {
        validate: () => {
          const errors = validateRuleSet(ruleSetFieldsOf(row));
          if (errors.length) throw new UnprocessableProblem('The rule set is not valid.', errors);
        },
      });
    });
    return toRuleSetDto(saved, []);
  }

  private async lockRuleSet(m: EntityManager, id: string): Promise<RuleSetVersion> {
    const row = await m.getRepository(RuleSetVersion).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!row) throw new NotFoundException(`Rule set version ${id} was not found.`);
    return row;
  }

  private authored(actor: AuthUser) {
    return { authorId: actor.id, authorName: actor.name, reviewerId: null, reviewerName: null, reviewNote: null, submittedAt: null, publishedAt: null };
  }
}

function ruleSetFieldsOf(r: RuleSetVersion): RuleSetFields {
  return {
    minAge: r.minAge, maxAge: r.maxAge, dtiCapBasisPoints: r.dtiCapBasisPoints, incomeMismatchPct: r.incomeMismatchPct,
    dtiProxyGrade: r.dtiProxyGrade, referrals: { ...r.referrals },
  };
}

/** Only the named keys, and only those present: a PATCH changes what it names. */
function pick<T extends object, K extends keyof T>(src: T, keys: readonly K[]): Partial<Pick<T, K>> {
  const out: Partial<Pick<T, K>> = {};
  for (const k of keys) if (src[k] !== undefined) out[k] = src[k];
  return out;
}

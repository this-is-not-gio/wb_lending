import { GRADES } from '@wb-lending/core';
import { DocumentType } from '../documents/document-type';
import { KNOCKOUT_KEYS, REFERRAL_KEYS, type ProductFields, type RuleSetFields } from './config-types';

/** Scorecard range (PL-Score 3.2 min/max): bands outside it can never be reached. */
export const SCORE_MIN = 450;
export const SCORE_MAX = 820;
export const CODE_PATTERN = /^[A-Z0-9]{2,10}$/;

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n);

/**
 * Pure server-side validation of a product version's fields. Returns messages that name the field
 * (a 422 carries them); an empty list means valid. `publishedRuleSets` are the rule-set version numbers
 * currently PUBLISHED.
 */
export function validateProductDraft(f: ProductFields, publishedRuleSets: ReadonlySet<number>): string[] {
  const e: string[] = [];
  if (typeof f.name !== 'string' || f.name.trim().length < 2 || f.name.trim().length > 80) e.push('name must be 2 to 80 characters');
  if (typeof f.coreProductRef !== 'string' || f.coreProductRef.trim().length < 1 || f.coreProductRef.trim().length > 40) {
    e.push('coreProductRef must be 1 to 40 characters');
  }
  const money = ['minAmountCentavos', 'maxAmountCentavos', 'autoApproveLimitCentavos'] as const;
  const moneyOk = new Set<string>();
  for (const k of money) {
    const v = f[k] as unknown;
    if (!isInt(v) || v <= 0) e.push(`${k} must be a positive whole number of centavos`);
    else moneyOk.add(k);
  }
  if (moneyOk.has('minAmountCentavos') && moneyOk.has('maxAmountCentavos') && f.minAmountCentavos > f.maxAmountCentavos) {
    e.push('minAmountCentavos must not exceed maxAmountCentavos');
  }
  if (moneyOk.has('autoApproveLimitCentavos') && moneyOk.has('maxAmountCentavos') && f.autoApproveLimitCentavos > f.maxAmountCentavos) {
    e.push('autoApproveLimitCentavos (auto-approval limit) must not exceed maxAmountCentavos');
  }
  const tenorOk = isInt(f.minTenorMonths) && isInt(f.maxTenorMonths);
  if (!isInt(f.minTenorMonths) || f.minTenorMonths < 1) e.push('minTenorMonths must be a whole number of at least 1');
  if (!isInt(f.maxTenorMonths) || f.maxTenorMonths < 1) e.push('maxTenorMonths must be a whole number of at least 1');
  if (tenorOk && f.minTenorMonths >= 1 && f.minTenorMonths > f.maxTenorMonths) e.push('minTenorMonths must not exceed maxTenorMonths');

  const bandOk = (n: unknown) => isInt(n) && n >= SCORE_MIN && n <= SCORE_MAX;
  if (!bandOk(f.declineBelow) || !bandOk(f.approveFrom)) {
    e.push(`bands: declineBelow and approveFrom must be whole scores from ${SCORE_MIN} to ${SCORE_MAX}`);
  } else if (f.declineBelow >= f.approveFrom) {
    e.push('bands: declineBelow must be lower than approveFrom');
  }

  if (!isInt(f.ruleSetVersion) || !publishedRuleSets.has(f.ruleSetVersion)) {
    e.push(`ruleSetVersion v${String(f.ruleSetVersion)} is not a published rule set`);
  }

  if (!Array.isArray(f.requiredDocuments)) {
    e.push('requiredDocuments must be a list');
  } else {
    const seen = new Set<string>();
    for (const d of f.requiredDocuments) {
      if (!d || !Object.values(DocumentType).includes(d.type) || typeof d.label !== 'string' || !d.label.trim()) {
        e.push('requiredDocuments entries need a known document type and a label');
        break;
      }
      if (seen.has(d.type)) {
        e.push(`requiredDocuments lists ${d.type} twice`);
        break;
      }
      seen.add(d.type);
    }
  }
  return e;
}

/** Pure validation of a rule-set version's fields. Knockout rules have no toggle and cannot be switched off. */
export function validateRuleSet(f: RuleSetFields): string[] {
  const e: string[] = [];
  const agesOk = isInt(f.minAge) && isInt(f.maxAge);
  if (!agesOk || f.minAge < 18 || f.maxAge > 100 || f.minAge >= f.maxAge) {
    e.push('age range: minAge and maxAge must be whole numbers with 18 <= minAge < maxAge <= 100');
  }
  if (!isInt(f.dtiCapBasisPoints) || f.dtiCapBasisPoints < 1 || f.dtiCapBasisPoints > 10000) {
    e.push('dtiCapBasisPoints must be a whole number from 1 to 10000');
  }
  if (!isInt(f.incomeMismatchPct) || f.incomeMismatchPct < 1 || f.incomeMismatchPct > 100) {
    e.push('incomeMismatchPct must be a whole number from 1 to 100');
  }
  if (!GRADES.includes(f.dtiProxyGrade)) e.push(`dtiProxyGrade must be one of ${GRADES.join(', ')}`);
  const referrals = (f.referrals ?? {}) as unknown as Record<string, unknown>;
  for (const key of Object.keys(referrals)) {
    if ((KNOCKOUT_KEYS as readonly string[]).includes(key)) e.push(`referrals.${key}: the ${key} rule is a knockout and cannot be switched off`);
    else if (!(REFERRAL_KEYS as readonly string[]).includes(key)) e.push(`referrals.${key} is not a known referral rule`);
  }
  for (const key of REFERRAL_KEYS) {
    if (typeof referrals[key] !== 'boolean') e.push(`referrals.${key} must be true or false`);
  }
  return e;
}

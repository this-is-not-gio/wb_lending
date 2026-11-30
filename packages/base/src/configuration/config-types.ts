import type { Grade } from '@wb-lending/core';
import type { ReferralToggleKey } from '../decisioning/engine/config';
import type { RequiredDocument } from '../documents/document-type';

/** `SUPERSEDED` is used by product versions only: rule sets stay published because products pin them. */
export const CONFIG_STATUSES = ['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'SUPERSEDED', 'DISCARDED'] as const;
export type ConfigStatus = (typeof CONFIG_STATUSES)[number];
export const OPEN_STATUSES: readonly ConfigStatus[] = ['DRAFT', 'IN_REVIEW'];

export const REFERRAL_KEYS: readonly ReferralToggleKey[] = ['dti', 'mismatch', 'thin', 'limit'];
/** Rules that can never be switched off ("hard policy rules, always first, not overridable"). */
export const KNOCKOUT_KEYS = ['age', 'sanctions', 'default'] as const;

export type Referrals = Record<ReferralToggleKey, boolean>;
export const ALL_REFERRALS_ACTIVE: Readonly<Referrals> = { dti: true, mismatch: true, thin: true, limit: true };

/** Editable fields of a product version. Money is integer centavos. */
export interface ProductFields {
  name: string;
  coreProductRef: string;
  minAmountCentavos: number;
  maxAmountCentavos: number;
  minTenorMonths: number;
  maxTenorMonths: number;
  autoApproveLimitCentavos: number;
  requiredDocuments: RequiredDocument[];
  declineBelow: number;
  approveFrom: number;
  ruleSetVersion: number;
}

/** Editable fields of a rule-set version. */
export interface RuleSetFields {
  minAge: number;
  maxAge: number;
  dtiCapBasisPoints: number;
  incomeMismatchPct: number;
  dtiProxyGrade: Grade;
  referrals: Referrals;
}

export interface Authorship {
  authorId: string;
  authorName: string;
  reviewerId: string | null;
  reviewerName: string | null;
  reviewNote: string | null;
}

export type ConfigAction = 'submit' | 'approve' | 'return' | 'discard';

import type { Bands, RuleSet } from '../decisioning/engine/config';
import type { ProductConfig } from '../decisioning/engine/types';
import type { ProductVersion } from './product-version.entity';
import type { RuleSetVersion } from './rule-set-version.entity';

export const versionLabel = (version: number) => `v${version}`;

/** The engine's RuleSet for a stored rule-set version. The engine stays pure: it never reads the database. */
export function toRuleSet(r: RuleSetVersion): RuleSet {
  return {
    version: versionLabel(r.version),
    minAge: r.minAge,
    maxAge: r.maxAge,
    dtiCapBasisPoints: r.dtiCapBasisPoints,
    incomeMismatchPct: r.incomeMismatchPct,
    dtiProxyGrade: r.dtiProxyGrade,
    referrals: { ...r.referrals },
  };
}

export const toBands = (v: Pick<ProductVersion, 'declineBelow' | 'approveFrom'>): Bands => ({ declineBelow: v.declineBelow, approveFrom: v.approveFrom });

/** What the decision input records about the product: the pinned version, not the current one. */
export const toProductConfig = (v: ProductVersion): ProductConfig => ({
  code: v.productCode,
  configVersion: versionLabel(v.version),
  autoApproveLimitCentavos: v.autoApproveLimitCentavos,
});

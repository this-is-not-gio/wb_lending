/** Recommendation reason codes with staff text (design D7). */
export const RECOMMENDATION_REASONS = {
  RR_THIN_FILE_MITIGATED: 'Thin bureau file, mitigated by other evidence',
  RR_INCOME_VERIFIED: 'Income verified by the officer',
  RR_REDUCED_EXPOSURE: 'Reduced exposure through a smaller amount or shorter tenor',
  RR_GREY_ZONE_ACCEPTABLE: 'Score in the grey zone but risk is acceptable',
  RR_POLICY_CONCERN: 'Policy or affordability concern',
  RR_OTHER: 'Other (note required)',
} as const;

export type RecommendationReasonCode = keyof typeof RECOMMENDATION_REASONS;
export const RECOMMENDATION_REASON_CODES = Object.keys(RECOMMENDATION_REASONS) as RecommendationReasonCode[];
export const isReasonCode = (c: unknown): c is RecommendationReasonCode =>
  typeof c === 'string' && Object.prototype.hasOwnProperty.call(RECOMMENDATION_REASONS, c);

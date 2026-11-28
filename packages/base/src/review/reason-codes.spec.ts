import { isReasonCode, RECOMMENDATION_REASON_CODES, RECOMMENDATION_REASONS } from './reason-codes';

describe('recommendation reason codes', () => {
  it('lists the six codes, each with staff text', () => {
    expect(RECOMMENDATION_REASON_CODES).toEqual([
      'RR_THIN_FILE_MITIGATED',
      'RR_INCOME_VERIFIED',
      'RR_REDUCED_EXPOSURE',
      'RR_GREY_ZONE_ACCEPTABLE',
      'RR_POLICY_CONCERN',
      'RR_OTHER',
    ]);
    for (const code of RECOMMENDATION_REASON_CODES) expect(RECOMMENDATION_REASONS[code].length).toBeGreaterThan(0);
  });

  it('rejects unknown codes', () => {
    expect(isReasonCode('RR_MADE_UP')).toBe(false);
    expect(isReasonCode('toString')).toBe(false);
    expect(isReasonCode(undefined)).toBe(false);
  });
});

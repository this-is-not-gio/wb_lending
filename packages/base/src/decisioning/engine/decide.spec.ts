import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { PL_SCORE_3_2, RULE_SET_V4 } from './config';
import { decide, dtiBasisPoints, score } from './decide';
import {
  ABOVE_LIMIT, caseInput, F1_MARIA, F2_JOEL, F3_LIZA, F6_SANCTIONS, GREY_ZONE, HIGH_DTI,
} from './fixtures';
import { REASON_CODES } from './reason-codes';
import type { DecisionInput } from './types';

const codes = (r: ReturnType<typeof decide>) => r.reasons.map((x) => x.code).sort();

describe('Policy knockouts (rule set v4)', () => {
  it('Under-age applicant', () => {
    const r = decide(caseInput(100_000, 12, { dateOfBirth: '2006-11-29' })); // 19 on the decision date
    expect(r.outcome).toBe('DECLINE');
    expect(codes(r)).toEqual(['KO_AGE']);
    const twenty = decide(caseInput(100_000, 12, { dateOfBirth: '2006-01-01' }));
    expect(twenty.ruleResults.find((x) => x.id === 'age')!.value).toBe(20);
    expect(codes(twenty)).toEqual(['KO_AGE']);
  });

  it('Invalid date of birth', () => {
    for (const dateOfBirth of ['1990/01/01', '2026-02-30', 'abc']) {
      expect(() => decide(caseInput(100_000, 12, { dateOfBirth }))).toThrow(RangeError);
    }
  });

  it('Multiple knockouts are all listed', () => {
    const r = decide(caseInput(100_000, 12, { dateOfBirth: '2006-01-01', sanctionsMatch: true }));
    expect(r.outcome).toBe('DECLINE');
    expect(codes(r)).toEqual(['KO_AGE', 'KO_SANCTIONS']);
  });

  it('Age boundaries pass', () => {
    const at21 = decide(caseInput(100_000, 12, { dateOfBirth: '2005-11-28' }));
    const at65 = decide(caseInput(100_000, 12, { dateOfBirth: '1960-11-29' })); // turns 66 tomorrow
    const at66 = decide(caseInput(100_000, 12, { dateOfBirth: '1960-11-28' }));
    expect(at21.ruleResults.find((x) => x.id === 'age')).toMatchObject({ value: 21, passed: true });
    expect(at65.ruleResults.find((x) => x.id === 'age')).toMatchObject({ value: 65, passed: true });
    expect(at66.ruleResults.find((x) => x.id === 'age')).toMatchObject({ value: 66, passed: false });
  });

  it('Knockout beats a high score', () => {
    const r = decide(caseInput(100_000, 12, { yearsAsCustomer: 8, sanctionsMatch: true }));
    const clean = decide(caseInput(100_000, 12, { yearsAsCustomer: 8 }));
    expect(clean.score!.score).toBe(768);
    expect(r.outcome).toBe('DECLINE');
    expect(codes(r)).toEqual(['KO_SANCTIONS']);
  });

  it('F6 Ramon Cruz sanctions hit auto-declines', () => {
    const r = decide(F6_SANCTIONS);
    expect(r.outcome).toBe('DECLINE');
    expect(codes(r)).toEqual(['KO_SANCTIONS']);
  });
});

describe('Referral triggers', () => {
  it('Above auto-approval limit', () => {
    const r = decide(ABOVE_LIMIT);
    expect(r.score).toMatchObject({ score: 705, grade: 'B' });
    expect(r.outcome).toBe('REFER');
    expect(r.triggers).toEqual(['REF_ABOVE_AUTO_LIMIT']);
  });

  it('Amount at the auto-approval limit', () => {
    const r = decide(caseInput(300_000, 36, { declaredMonthlyIncomeCentavos: 12_000_000, verifiedMonthlyIncomeCentavos: 12_000_000 }));
    expect(r.triggers).not.toContain('REF_ABOVE_AUTO_LIMIT');
    expect(r.outcome).toBe('APPROVE');
  });

  it('DTI above cap', () => {
    const r = decide(HIGH_DTI);
    expect(r.dtiBasisPoints).toBe(4200);
    expect(r.score).toMatchObject({ score: 668, grade: 'C' });
    expect(r.outcome).toBe('REFER');
    expect(r.triggers.sort()).toEqual(['REF_DTI', 'REF_GREY_ZONE']);
  });

  it('DTI alone causes referral', () => {
    const r = decide({ ...HIGH_DTI, applicant: { ...HIGH_DTI.applicant, yearsAsCustomer: 8 } });
    expect(r.score).toMatchObject({ score: 723, grade: 'B' });
    expect(r.outcome).toBe('REFER');
    expect(r.triggers).toEqual(['REF_DTI']);
  });

  it('DTI exactly at cap', () => {
    const atCap = { ...HIGH_DTI, applicant: { ...HIGH_DTI.applicant, yearsAsCustomer: 8, existingMonthlyObligationsCentavos: 962_000 } };
    expect(dtiBasisPoints(atCap)).toBe(4000);
    const r = decide(atCap);
    expect(r.triggers).not.toContain('REF_DTI');
    expect(r.outcome).toBe('APPROVE');
  });

  it('F3 Liza Navarro income mismatch refers', () => {
    const r = decide(F3_LIZA);
    expect(r.outcome).toBe('REFER');
    expect(r.triggers).toEqual(['REF_INCOME_MISMATCH']);
    expect(r.score!.grade).toBe('B');
  });

  it('Income difference of exactly 15% does not fire', () => {
    const r = decide(caseInput(100_000, 12, { declaredMonthlyIncomeCentavos: 10_000_000, verifiedMonthlyIncomeCentavos: 8_500_000 }));
    expect(r.triggers).not.toContain('REF_INCOME_MISMATCH');
  });
});

describe('Switched-off referral rules', () => {
  const thinFile = caseInput(100_000, 12, { yearsAsCustomer: 8 }, 'THIN');
  const off = (k: 'dti' | 'mismatch' | 'thin' | 'limit') => ({ ...RULE_SET_V4, version: 'v5', referrals: { [k]: false } });

  it('thin file refers while the rule is active', () => {
    const r = decide(thinFile);
    expect(r.outcome).toBe('REFER');
    expect(r.triggers).toEqual(['REF_THIN_FILE']);
  });

  it('a disabled thin rule is recorded as passed with threshold "disabled" and does not refer', () => {
    const r = decide(thinFile, off('thin'));
    expect(r.outcome).toBe('APPROVE');
    expect(r.triggers).toEqual([]);
    expect(r.ruleResults.find((x) => x.id === 'thin')).toMatchObject({ type: 'REFERRAL', passed: true, threshold: 'disabled', value: 'THIN' });
    expect(r.versions.ruleSet).toBe('v5');
  });

  it('each referral can be switched off; knockouts and screening cannot', () => {
    expect(decide(ABOVE_LIMIT, off('limit')).triggers).not.toContain('REF_ABOVE_AUTO_LIMIT');
    expect(decide(HIGH_DTI, off('dti')).triggers).not.toContain('REF_DTI');
    expect(decide(F3_LIZA, off('mismatch')).outcome).toBe('APPROVE');
    const hit = decide(F6_SANCTIONS, { ...RULE_SET_V4, referrals: { dti: false, mismatch: false, thin: false, limit: false } });
    expect(hit.outcome).toBe('DECLINE');
    expect(hit.ruleResults.find((x) => x.id === 'sanctions')).toMatchObject({ type: 'KNOCKOUT', passed: false });
  });

  it('a rule set without toggles is unchanged (v4 stays byte-identical)', () => {
    expect(decide(F2_JOEL)).toEqual(decide(F2_JOEL, { ...RULE_SET_V4, referrals: undefined }));
  });
});

describe('Non-positive income edge cases', () => {
  it('Non-positive verified income', () => {
    const input = caseInput(100_000, 12, { declaredMonthlyIncomeCentavos: 0, verifiedMonthlyIncomeCentavos: 0 });
    expect(dtiBasisPoints(input)).toBeNull();
    const r = decide(input);
    expect(codes(r)).toContain('REF_DTI');
    expect(r.score!.factors.find((f) => /dti/i.test(f.factor))!.points).toBe(-35);
  });

  it('Non-positive declared income', () => {
    const r = decide(caseInput(100_000, 12, { declaredMonthlyIncomeCentavos: 0 }));
    expect(codes(r)).toContain('REF_INCOME_MISMATCH');
  });
});

describe('PL-Score 3.2 scorecard', () => {
  it('F1 Maria Santos approves', () => {
    const r = decide(F1_MARIA);
    expect(r.score).toMatchObject({ score: 746, grade: 'A', probabilityOfDefaultPct: 1.7 });
    expect(r.outcome).toBe('APPROVE');
    expect(r.triggers).toEqual([]);
  });

  it('F2 Joel Reyes refers on thin file', () => {
    const r = decide(F2_JOEL);
    expect(r.score).toMatchObject({ score: 612, grade: 'C' });
    expect(r.outcome).toBe('REFER');
    expect(r.triggers.sort()).toEqual(['REF_GREY_ZONE', 'REF_THIN_FILE']);
  });

  it('Grey-zone applicant refers', () => {
    const r = decide(GREY_ZONE);
    expect(r.score).toMatchObject({ score: 684, grade: 'C' });
    expect(r.outcome).toBe('REFER');
    expect(r.triggers).toEqual(['REF_GREY_ZONE']);
  });

  it('Score clamp', () => {
    // The v3.2 table itself spans 475..768, so the clamp is exercised with a test scorecard.
    const facts = { yearsAsCustomer: 8, fileType: 'FULL' as const, dtiBasisPoints: 1000, stableInflow: true, recentMissedPayment: false };
    expect(score(facts, { ...PL_SCORE_3_2, base: 900 }).score).toBe(820);
    expect(score({ ...facts, yearsAsCustomer: 0 }, { ...PL_SCORE_3_2, base: 100 }).score).toBe(450);
  });

  it('factor points sum to the score', () => {
    const s = decide(F1_MARIA).score!;
    expect(s.factors.reduce((a, f) => a + f.points, 0)).toBe(s.score);
  });
});

describe('Decision order', () => {
  it('Score below decline band', () => {
    const r = decide(caseInput(100_000, 12, {
      yearsAsCustomer: 0, stableInflow: false, recentMissedPayment: true,
      declaredMonthlyIncomeCentavos: 3_000_000, verifiedMonthlyIncomeCentavos: 3_000_000, existingMonthlyObligationsCentavos: 0,
    }));
    expect(r.dtiBasisPoints).toBeGreaterThanOrEqual(2500);
    expect(r.dtiBasisPoints).toBeLessThan(3500);
    expect(r.score!.score).toBe(590);
    expect(r.outcome).toBe('DECLINE');
    expect(codes(r)).toEqual(['SCORE_BELOW_CUTOFF']);
  });

  it.each([
    ['F1', F1_MARIA, 'APPROVE'], ['F2', F2_JOEL, 'REFER'], ['F3', F3_LIZA, 'REFER'], ['F6', F6_SANCTIONS, 'DECLINE'],
    ['high DTI', HIGH_DTI, 'REFER'], ['grey zone', GREY_ZONE, 'REFER'], ['above limit', ABOVE_LIMIT, 'REFER'],
  ])('seeded case %s => %s', (_n, input, outcome) => {
    expect(decide(input).outcome).toBe(outcome);
  });
});

describe('Bureau outage routes to manual review', () => {
  it('Outage on a clean applicant', () => {
    const r = decide({ ...F1_MARIA, bureau: { status: 'UNAVAILABLE' } });
    expect(r.outcome).toBe('REFER');
    expect(r.triggers).toEqual(['BUREAU_UNAVAILABLE']);
    expect(r.reasons[0].staff).toBe('Credit bureau unavailable: routed to manual review.');
    expect(r.score).toBeNull();
  });

  it('Outage does not mask a knockout', () => {
    const r = decide({ ...F6_SANCTIONS, bureau: { status: 'UNAVAILABLE' } });
    expect(r.outcome).toBe('DECLINE');
    expect(codes(r)).toEqual(['KO_SANCTIONS']);
  });
});

describe('Reason codes', () => {
  it('Sanctions decline is borrower-safe', () => {
    const borrower = decide(F6_SANCTIONS).reasons[0].borrower.toLowerCase();
    expect(borrower).not.toMatch(/sanction|watchlist/);
  });

  it('no borrower text reveals scores, thresholds or watchlists', () => {
    for (const { borrower } of Object.values(REASON_CODES)) {
      expect(borrower).not.toMatch(/\d|%|score|sanction|watchlist|threshold/i);
    }
  });

  it('every non-approve result carries at least one reason', () => {
    for (const input of [F2_JOEL, F3_LIZA, F6_SANCTIONS, HIGH_DTI, GREY_ZONE, ABOVE_LIMIT, { ...F1_MARIA, bureau: { status: 'UNAVAILABLE' as const } }]) {
      const r = decide(input);
      expect(r.outcome).not.toBe('APPROVE');
      expect(r.reasons.length).toBeGreaterThan(0);
    }
  });
});

describe('Reproducible decision record payload', () => {
  it('Replay from snapshot', () => {
    const original = decide(F2_JOEL);
    expect(original.versions).toEqual({ ruleSet: 'v4', scorecard: 'PL-Score 3.2', productConfig: 'v6' });
    expect(original.input).toEqual(F2_JOEL);
    const replay = decide(JSON.parse(JSON.stringify(original.input)));
    expect(replay).toEqual(original);
  });

  it('snapshot is isolated from later mutation of the input', () => {
    const input = structuredClone(F1_MARIA);
    const r = decide(input);
    input.application.amountCentavos = 1;
    expect(r.input.application.amountCentavos).toBe(15_000_000);
  });

  it('engine never reads the clock or randomness', () => {
    for (const f of readdirSync(__dirname).filter((n) => n.endsWith('.ts') && !n.endsWith('.spec.ts'))) {
      const src = readFileSync(join(__dirname, f), 'utf8');
      expect(src).not.toMatch(/Date\.now|new Date\(\)|Math\.random/);
    }
  });
});

describe('AML screening outage routes to manual review', () => {
  const down = { status: 'UNAVAILABLE', kind: 'OUTAGE' } as const;
  const unscreened = (input: DecisionInput): DecisionInput => ({
    ...input,
    applicant: { ...input.applicant, sanctionsMatch: null },
    screening: down,
  });

  it('Outage on a clean applicant', () => {
    const r = decide(unscreened(F1_MARIA));
    expect(r.outcome).toBe('REFER');
    expect(r.triggers).toEqual(['AML_UNAVAILABLE']);
    expect(r.reasons[0].staff).toBe('AML screening unavailable: routed to manual review.');
    expect(r.score!.score).toBe(746);
    expect(r.ruleResults.find((x) => x.id === 'sanctions')).toBeUndefined();
  });

  it('Outage does not mask another knockout', () => {
    const r = decide(unscreened(caseInput(50_000, 12, { dateOfBirth: '2010-01-01' })));
    expect(r.outcome).toBe('DECLINE');
    expect(codes(r)).toEqual(['KO_AGE']);
  });

  it('Outage with a low score', () => {
    const r = decide(unscreened(caseInput(100_000, 12, {
      yearsAsCustomer: 0, stableInflow: false, recentMissedPayment: true,
      declaredMonthlyIncomeCentavos: 3_000_000, verifiedMonthlyIncomeCentavos: 3_000_000, existingMonthlyObligationsCentavos: 0,
    })));
    expect(r.outcome).toBe('DECLINE');
    expect(codes(r)).toEqual(['SCORE_BELOW_CUTOFF']);
  });

  it('Both services unavailable', () => {
    const r = decide({ ...unscreened(F1_MARIA), bureau: { status: 'UNAVAILABLE' } });
    expect(r.outcome).toBe('REFER');
    expect(r.triggers).toEqual(['BUREAU_UNAVAILABLE', 'AML_UNAVAILABLE']);
    expect(r.score).toBeNull();
  });

  it('Sanctions match still declines', () => {
    const r = decide({ ...F6_SANCTIONS, screening: { status: 'OK', match: true } });
    expect(r.outcome).toBe('DECLINE');
    expect(codes(r)).toEqual(['KO_SANCTIONS']);
  });

  it('A healthy screen changes no outcome', () => {
    for (const input of [F1_MARIA, F2_JOEL, F3_LIZA, HIGH_DTI, GREY_ZONE, ABOVE_LIMIT]) {
      const r = decide({ ...input, screening: { status: 'OK', match: false } });
      expect(r.outcome).toBe(decide(input).outcome);
      expect(r.triggers).toEqual(decide(input).triggers);
    }
  });

  it('Property: unavailable screening never approves', () => {
    const amounts = [10_000, 50_000, 150_000, 299_000, 400_000];
    const tenors = [6, 12, 24, 36];
    const years = [0, 2, 6, 10];
    const files = ['FULL', 'THIN', 'NONE', 'UNAVAILABLE'] as const;
    for (const a of amounts) for (const t of tenors) for (const y of years) for (const f of files) {
      for (const inflow of [true, false]) {
        const r = decide(unscreened(caseInput(a, t, { yearsAsCustomer: y, stableInflow: inflow }, f)));
        expect(r.outcome).not.toBe('APPROVE');
      }
    }
  });

  it('Old snapshot without screening replays to its stored result', () => {
    const stored = decide(F1_MARIA);
    expect('screening' in stored.input).toBe(false);
    expect(decide(stored.input)).toEqual(stored);
    expect(stored.ruleResults.map((x) => x.id)).not.toContain('screening');
  });
});

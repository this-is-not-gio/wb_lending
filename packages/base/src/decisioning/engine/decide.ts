// One-way dependency: the engine reuses pure pricing from booking/schedule (which never imports decisioning).
import { InputRangeError } from '@wb-lending/core';
import { price } from '../../booking/schedule/pricing';
import { PL_BANDS, PL_SCORE_3_2, RULE_SET_V4, type Bands, type ReferralToggleKey, type RuleSet, type Scorecard } from './config';
import { reason } from './reason-codes';
import type { DecisionInput, DecisionResult, Grade, RuleResult, ScoreBreakdown, BureauFileType } from './types';

/** Whole years between dateOfBirth and decisionDate (both YYYY-MM-DD). */
export function ageOn(dateOfBirth: string, decisionDate: string): number {
  for (const d of [dateOfBirth, decisionDate]) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
    const [y, mo, day] = m ? m.slice(1).map(Number) : [0, 0, 0];
    const t = new Date(Date.UTC(y, mo - 1, day));
    if (!m || t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== day) {
      throw new InputRangeError(`invalid date: ${d}`);
    }
  }
  const [by, bm, bd] = dateOfBirth.split('-').map(Number);
  const [dy, dm, dd] = decisionDate.split('-').map(Number);
  return dy - by - (dm < bm || (dm === bm && dd < bd) ? 1 : 0);
}

/** DTI in whole basis points, rounded down, using the installment at the proxy grade. Null if income is not positive. */
export function dtiBasisPoints(input: DecisionInput, rules: RuleSet = RULE_SET_V4): number | null {
  const income = input.applicant.verifiedMonthlyIncomeCentavos;
  if (income <= 0) return null;
  const { installmentCentavos } = price(input.application.amountCentavos, input.application.tenorMonths, rules.dtiProxyGrade);
  return Math.floor(((input.applicant.existingMonthlyObligationsCentavos + installmentCentavos) * 10000) / income);
}

export function screeningUnavailable(input: DecisionInput): boolean {
  return input.screening?.status === 'UNAVAILABLE';
}

export function knockouts(input: DecisionInput, rules: RuleSet = RULE_SET_V4): RuleResult[] {
  const age = ageOn(input.applicant.dateOfBirth, input.decisionDate);
  const results: RuleResult[] = [
    { id: 'age', type: 'KNOCKOUT', passed: age >= rules.minAge && age <= rules.maxAge, value: age, threshold: `${rules.minAge}–${rules.maxAge}`, reasonCode: 'KO_AGE' },
    { id: 'sanctions', type: 'KNOCKOUT', passed: !input.applicant.sanctionsMatch, value: input.applicant.sanctionsMatch, threshold: 'no match', reasonCode: 'KO_SANCTIONS' },
    { id: 'default', type: 'KNOCKOUT', passed: !input.applicant.existingDefault, value: input.applicant.existingDefault, threshold: 'no default', reasonCode: 'KO_DEFAULT' },
  ];
  // Unavailable screening cannot be evaluated: drop the sanctions knockout; the screening referral rule refers instead.
  return screeningUnavailable(input) ? results.filter((r) => r.id !== 'sanctions') : results;
}

/** Data-driven referral triggers (the grey-zone trigger depends on the score and is added in decide()). */
export function referralRules(input: DecisionInput, dti: number | null, rules: RuleSet = RULE_SET_V4): RuleResult[] {
  const { declaredMonthlyIncomeCentavos: declared, verifiedMonthlyIncomeCentavos: verified } = input.applicant;
  const mismatch = declared <= 0 || Math.abs(declared - verified) * 100 > rules.incomeMismatchPct * declared;
  const fileType = input.bureau.status === 'OK' ? input.bureau.fileType : null;
  const results: RuleResult[] = [
    { id: 'dti', type: 'REFERRAL', passed: dti !== null && dti <= rules.dtiCapBasisPoints, value: dti, threshold: `<= ${rules.dtiCapBasisPoints} bps`, reasonCode: 'REF_DTI' },
    { id: 'mismatch', type: 'REFERRAL', passed: !mismatch, value: verified, threshold: `within ${rules.incomeMismatchPct}% of declared`, reasonCode: 'REF_INCOME_MISMATCH' },
    { id: 'limit', type: 'REFERRAL', passed: input.application.amountCentavos <= input.product.autoApproveLimitCentavos, value: input.application.amountCentavos, threshold: `<= ${input.product.autoApproveLimitCentavos}`, reasonCode: 'REF_ABOVE_AUTO_LIMIT' },
  ];
  if (fileType !== null) {
    results.splice(2, 0, { id: 'thin', type: 'REFERRAL', passed: fileType === 'FULL', value: fileType, threshold: 'FULL', reasonCode: 'REF_THIN_FILE' });
  }
  // Only when screening is in the input, so records stored before this rule replay to exactly what they stored.
  if (input.screening) {
    results.push({ id: 'screening', type: 'REFERRAL', passed: input.screening.status === 'OK', value: input.screening.status, threshold: 'available', reasonCode: 'AML_UNAVAILABLE' });
  }
  // A switched-off referral is recorded as passed with threshold "disabled" and can never trigger a referral.
  return results.map((r) => (rules.referrals?.[r.id as ReferralToggleKey] === false ? { ...r, passed: true, threshold: 'disabled' } : r));
}

export function gradeFor(score: number, card: Scorecard = PL_SCORE_3_2): Grade {
  return card.grades.find((g) => score >= g.min)?.grade ?? 'E';
}

export function score(
  facts: { yearsAsCustomer: number; fileType: BureauFileType; dtiBasisPoints: number | null; stableInflow: boolean; recentMissedPayment: boolean },
  card: Scorecard = PL_SCORE_3_2,
): ScoreBreakdown {
  const dti = facts.dtiBasisPoints;
  const dtiPoints = dti === null ? card.dtiElsePoints : card.dtiBands.find((b) => dti < b.belowBasisPoints)?.points ?? card.dtiElsePoints;
  const factors = [
    { factor: 'base', points: card.base },
    { factor: 'yearsAsCustomer', points: card.perYearAsCustomer * Math.min(Math.max(facts.yearsAsCustomer, 0), card.maxYears) },
    { factor: 'bureauFile', points: card.bureau[facts.fileType] },
    { factor: 'dti', points: dtiPoints },
    { factor: 'stableInflow', points: facts.stableInflow ? card.stableInflow : 0 },
    { factor: 'recentMissedPayment', points: facts.recentMissedPayment ? card.recentMissedPayment : 0 },
  ];
  const raw = factors.reduce((s, f) => s + f.points, 0);
  const value = Math.min(card.max, Math.max(card.min, raw));
  const probabilityOfDefaultPct = Math.max(0.6, Math.round((900 - value) / 9) / 10);
  return { score: value, grade: gradeFor(value, card), probabilityOfDefaultPct, factors };
}

/**
 * Order (PRD §7.1): knockouts -> score -> band -> triggers. Pure and deterministic:
 * the same input always yields a deep-equal result (ADR-0001 R4).
 */
export function decide(
  input: DecisionInput,
  rules: RuleSet = RULE_SET_V4,
  card: Scorecard = PL_SCORE_3_2,
  bands: Bands = PL_BANDS,
): DecisionResult {
  const snapshot: DecisionInput = structuredClone(input);
  const versions = { ruleSet: rules.version, scorecard: card.version, productConfig: input.product.configVersion };
  const dti = dtiBasisPoints(input, rules);
  const ko = knockouts(input, rules);
  const referral = referralRules(input, dti, rules);
  const ruleResults = [...ko, ...referral];

  const base = { versions, input: snapshot, dtiBasisPoints: dti };
  const failedKo = ko.filter((r) => !r.passed);
  if (failedKo.length > 0) {
    return { ...base, outcome: 'DECLINE', ruleResults, score: null, reasons: failedKo.map((r) => reason(r.reasonCode)), triggers: [] };
  }

  const firedTriggers = referral.filter((r) => !r.passed).map((r) => r.reasonCode);

  if (input.bureau.status === 'UNAVAILABLE') {
    const triggers = ['BUREAU_UNAVAILABLE', ...firedTriggers];
    return { ...base, outcome: 'REFER', ruleResults, score: null, reasons: triggers.map(reason), triggers };
  }

  const breakdown = score(
    {
      yearsAsCustomer: input.applicant.yearsAsCustomer,
      fileType: input.bureau.fileType,
      dtiBasisPoints: dti,
      stableInflow: input.applicant.stableInflow,
      recentMissedPayment: input.applicant.recentMissedPayment,
    },
    card,
  );

  if (breakdown.score < bands.declineBelow) {
    return { ...base, outcome: 'DECLINE', ruleResults, score: breakdown, reasons: [reason('SCORE_BELOW_CUTOFF')], triggers: [] };
  }

  const triggers = [...firedTriggers];
  if (breakdown.score < bands.approveFrom) triggers.push('REF_GREY_ZONE');
  if (triggers.length > 0) {
    return { ...base, outcome: 'REFER', ruleResults, score: breakdown, reasons: triggers.map(reason), triggers };
  }
  return { ...base, outcome: 'APPROVE', ruleResults, score: breakdown, reasons: [], triggers: [] };
}

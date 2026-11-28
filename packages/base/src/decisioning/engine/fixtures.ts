import type { ApplicantFacts, BureauFileType, DecisionInput } from './types';

/** Synthetic inputs matching design.md "Seed input contract". Amounts in centavos. */
export const DECISION_DATE = '2026-11-28';
export const PL_PRODUCT = { code: 'PL', configVersion: 'v6', autoApproveLimitCentavos: 30_000_000 };

const peso = (n: number) => n * 100;

function applicant(over: Partial<ApplicantFacts>): ApplicantFacts {
  return {
    dateOfBirth: '1990-01-15',
    yearsAsCustomer: 5,
    declaredMonthlyIncomeCentavos: peso(80_000),
    verifiedMonthlyIncomeCentavos: peso(80_000),
    existingMonthlyObligationsCentavos: peso(5_000),
    sanctionsMatch: false,
    existingDefault: false,
    stableInflow: true,
    recentMissedPayment: false,
    ...over,
  };
}

export function caseInput(
  amountPesos: number,
  tenorMonths: number,
  facts: Partial<ApplicantFacts>,
  fileType: BureauFileType | 'UNAVAILABLE' = 'FULL',
): DecisionInput {
  return {
    decisionDate: DECISION_DATE,
    application: { amountCentavos: peso(amountPesos), tenorMonths },
    applicant: applicant(facts),
    bureau: fileType === 'UNAVAILABLE' ? { status: 'UNAVAILABLE' } : { status: 'OK', fileType },
    product: { ...PL_PRODUCT },
  };
}

// F1 Maria Santos: 6y, FULL, DTI ~17%, inflow => 746 A APPROVE
export const F1_MARIA = caseInput(150_000, 24, { dateOfBirth: '1992-03-10', yearsAsCustomer: 6 });
// F2 Joel Reyes: 2y, THIN, DTI ~29%, no inflow => 612 C REFER
export const F2_JOEL = caseInput(200_000, 36, {
  dateOfBirth: '1997-06-02', yearsAsCustomer: 2, declaredMonthlyIncomeCentavos: peso(40_000),
  verifiedMonthlyIncomeCentavos: peso(40_000), existingMonthlyObligationsCentavos: peso(3_000), stableInflow: false,
}, 'THIN');
// F6 Ramon Cruz: sanctions hit => DECLINE KO_SANCTIONS
export const F6_SANCTIONS = caseInput(50_000, 12, { dateOfBirth: '1985-09-20', sanctionsMatch: true });
// F3 Liza Navarro: declared 70k vs verified 55k (>15%), ₱300k (at limit) => 735 B REFER on mismatch only
export const F3_LIZA = caseInput(300_000, 36, {
  dateOfBirth: '1988-04-11', declaredMonthlyIncomeCentavos: peso(70_000), verifiedMonthlyIncomeCentavos: peso(55_000),
  existingMonthlyObligationsCentavos: peso(0),
});
// High DTI: 3y, FULL, DTI exactly 42.00% => 668 C REFER (DTI + grey zone)
export const HIGH_DTI = caseInput(180_000, 24, {
  dateOfBirth: '1988-02-01', yearsAsCustomer: 3, declaredMonthlyIncomeCentavos: peso(50_000),
  verifiedMonthlyIncomeCentavos: peso(50_000), existingMonthlyObligationsCentavos: peso(10_620),
});
// Grey zone: 4y, FULL, DTI <25%, inflow, missed payment => 684 C REFER
export const GREY_ZONE = caseInput(120_000, 24, {
  dateOfBirth: '1981-07-07', yearsAsCustomer: 4, declaredMonthlyIncomeCentavos: peso(60_000),
  verifiedMonthlyIncomeCentavos: peso(60_000), existingMonthlyObligationsCentavos: peso(2_000), recentMissedPayment: true,
});
// Above auto-limit: 5y, FULL, DTI <25%, no inflow, ₱400k => 705 B REFER
export const ABOVE_LIMIT = caseInput(400_000, 36, {
  dateOfBirth: '1976-05-05', declaredMonthlyIncomeCentavos: peso(120_000),
  verifiedMonthlyIncomeCentavos: peso(120_000), stableInflow: false,
});

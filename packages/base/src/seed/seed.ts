import { DataSource } from 'typeorm';
import { Role } from '@wb-lending/core';
import { Staff } from '../staff/staff.entity';
import { Product } from '../catalog/product.entity';
import { Applicant } from '../catalog/applicant.entity';

/** Fixed ids so tests, demos and the backoffice can reference seeded rows. */
export const SEED = {
  staff: {
    paolo: '00000000-0000-4000-8000-000000000001',
    rina: '00000000-0000-4000-8000-000000000002',
    marco: '00000000-0000-4000-8000-000000000003',
    ella: '00000000-0000-4000-8000-000000000004',
  },
  product: { pl: '10000000-0000-4000-8000-000000000001' },
  applicant: {
    maria: '20000000-0000-4000-8000-000000000001',
    joel: '20000000-0000-4000-8000-000000000002',
    sanctions: '20000000-0000-4000-8000-000000000003',
    highDti: '20000000-0000-4000-8000-000000000004',
    greyZone: '20000000-0000-4000-8000-000000000005',
    aboveLimit: '20000000-0000-4000-8000-000000000006',
  },
} as const;

const peso = (p: number) => p * 100;

export const STAFF: Staff[] = [
  { id: SEED.staff.paolo, name: 'Paolo Tan', role: Role.LOAN_OFFICER, approvalLimitCentavos: null, allowedGrades: [] },
  { id: SEED.staff.rina, name: 'Rina Aquino', role: Role.APPROVER, approvalLimitCentavos: peso(1_000_000), allowedGrades: ['A', 'B', 'C'] },
  { id: SEED.staff.marco, name: 'Marco Bautista', role: Role.LOAN_OPS, approvalLimitCentavos: null, allowedGrades: [] },
  { id: SEED.staff.ella, name: 'Ella Reyes', role: Role.LOAN_OPS_SUPERVISOR, approvalLimitCentavos: null, allowedGrades: [] },
];

export const PRODUCTS: Product[] = [
  {
    id: SEED.product.pl,
    code: 'PL',
    name: 'Personal loan',
    minAmountCentavos: peso(20_000),
    maxAmountCentavos: peso(500_000),
    minTenorMonths: 6,
    maxTenorMonths: 36,
    autoApproveLimitCentavos: peso(300_000),
    configVersion: 'v6',
  },
];

const base = { sanctionsMatch: false, existingDefault: false, recentMissedPayment: false };

/** Synthetic people only. Scores are produced later by the decisioning change. */
export const APPLICANTS: Applicant[] = [
  { ...base, id: SEED.applicant.maria, fullName: 'Maria Santos', dateOfBirth: '1988-03-14',
    declaredMonthlyIncomeCentavos: peso(85_000), verifiedMonthlyIncomeCentavos: peso(85_000),
    monthlyObligationsCentavos: peso(8_000), yearsAsCustomer: 6, bureauFile: 'FULL', stableInflow: true },
  { ...base, id: SEED.applicant.joel, fullName: 'Joel Reyes', dateOfBirth: '1996-07-02',
    declaredMonthlyIncomeCentavos: peso(45_000), verifiedMonthlyIncomeCentavos: peso(45_000),
    monthlyObligationsCentavos: peso(4_000), yearsAsCustomer: 1, bureauFile: 'THIN', stableInflow: false },
  { ...base, id: SEED.applicant.sanctions, fullName: 'Carlos Mendoza', dateOfBirth: '1979-11-20',
    declaredMonthlyIncomeCentavos: peso(60_000), verifiedMonthlyIncomeCentavos: peso(60_000),
    monthlyObligationsCentavos: peso(5_000), yearsAsCustomer: 3, bureauFile: 'FULL', stableInflow: true,
    sanctionsMatch: true },
  { ...base, id: SEED.applicant.highDti, fullName: 'Ana Villanueva', dateOfBirth: '1985-05-09',
    declaredMonthlyIncomeCentavos: peso(40_000), verifiedMonthlyIncomeCentavos: peso(40_000),
    monthlyObligationsCentavos: peso(15_000), yearsAsCustomer: 4, bureauFile: 'FULL', stableInflow: true },
  { ...base, id: SEED.applicant.greyZone, fullName: 'Ramon Cruz', dateOfBirth: '1990-01-25',
    declaredMonthlyIncomeCentavos: peso(50_000), verifiedMonthlyIncomeCentavos: peso(50_000),
    monthlyObligationsCentavos: peso(5_000), yearsAsCustomer: 2, bureauFile: 'FULL', stableInflow: false },
  { ...base, id: SEED.applicant.aboveLimit, fullName: 'Liza Fernandez', dateOfBirth: '1983-09-30',
    declaredMonthlyIncomeCentavos: peso(150_000), verifiedMonthlyIncomeCentavos: peso(150_000),
    monthlyObligationsCentavos: peso(10_000), yearsAsCustomer: 5, bureauFile: 'FULL', stableInflow: true },
];

/** Idempotent: upserts by fixed id, so running it twice leaves the same rows. */
export async function seed(ds: DataSource): Promise<void> {
  await ds.transaction(async (m) => {
    await m.upsert(Staff, STAFF, ['id']);
    await m.upsert(Product, PRODUCTS, ['id']);
    await m.upsert(Applicant, APPLICANTS, ['id']);
  });
}

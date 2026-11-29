import { DataSource } from 'typeorm';
import { AuthUser, Role } from '@wb-lending/core';
import { Staff } from '../staff/staff.entity';
import { DocumentType } from '../documents/document-type';
import { DocumentFile } from '../documents/document.entity';
import { Product } from '../catalog/product.entity';
import { Applicant, BureauFile } from '../catalog/applicant.entity';
import { Application } from '../application/application.entity';
import { ApplicationService } from '../application/application.service';
import { SYSTEM_ACTOR } from '../decisioning/system-actor';
import {
  ABOVE_LIMIT, F1_MARIA, F2_JOEL, F6_SANCTIONS, GREY_ZONE, HIGH_DTI,
} from '../decisioning/engine/fixtures';
import type { DecisionInput } from '../decisioning/engine/types';

/** Fixed ids so tests, demos and the backoffice can reference seeded rows. */
export const SEED = {
  staff: {
    paolo: '00000000-0000-4000-8000-000000000001',
    rina: '00000000-0000-4000-8000-000000000002',
    marco: '00000000-0000-4000-8000-000000000003',
    ella: '00000000-0000-4000-8000-000000000004',
    jun: '00000000-0000-4000-8000-000000000005',
  },
  /** Non-login actor that owns automated status changes. A system actor, not a person: it is a `staff` row (needed for history foreign keys) with role SYSTEM, which can never sign in. */
  engine: SYSTEM_ACTOR.id,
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
  { id: SEED.staff.jun, name: 'Jun Ramos', role: Role.COLLECTIONS, approvalLimitCentavos: null, allowedGrades: [] },
];

const ENGINE: Staff = { id: SYSTEM_ACTOR.id, name: SYSTEM_ACTOR.name, role: Role.SYSTEM, approvalLimitCentavos: null, allowedGrades: [] };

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
    requiredDocuments: [
      { type: DocumentType.GOVERNMENT_ID, label: 'Government ID' },
      { type: DocumentType.PAYSLIP, label: 'Payslip (latest month)' },
    ],
  },
];

/**
 * Synthetic people only. Each applicant's facts come from its decision-engine fixture (design D9),
 * so the engine unit tests and the seeded demo scores share one source of truth.
 */
function applicantFrom(id: string, fullName: string, employer: string, input: DecisionInput, bureauFile: BureauFile): Applicant {
  const f = input.applicant;
  return {
    id,
    fullName,
    employer,
    dateOfBirth: f.dateOfBirth,
    declaredMonthlyIncomeCentavos: f.declaredMonthlyIncomeCentavos,
    verifiedMonthlyIncomeCentavos: f.verifiedMonthlyIncomeCentavos,
    monthlyObligationsCentavos: f.existingMonthlyObligationsCentavos,
    yearsAsCustomer: f.yearsAsCustomer,
    sanctionsMatch: f.sanctionsMatch,
    existingDefault: f.existingDefault,
    bureauFile,
    stableInflow: f.stableInflow,
    recentMissedPayment: f.recentMissedPayment,
  };
}

/**
 * Demo cases in display order: applicant id, input fixture (amount, tenor, facts), bureau file, and how long ago
 * the case entered its stage, so every SLA state shows (REFERRED target is 8h: Joel on track, Liza due soon,
 * Ana breached, Ramon way past; Maria is on track in APPROVED; Carlos is declined, so no SLA).
 */
const DEMO = [
  { id: SEED.applicant.maria, name: 'Maria Santos', employer: 'Lumen Health Systems', fixture: F1_MARIA, bureau: 'FULL' as const, purpose: 'Home renovation' , hoursAgo: 2 },
  { id: SEED.applicant.joel, name: 'Joel Reyes', employer: 'Brightline BPO Services', fixture: F2_JOEL, bureau: 'THIN' as const, purpose: 'Small business inventory' , hoursAgo: 3 },
  { id: SEED.applicant.sanctions, name: 'Carlos Mendoza', employer: 'Undisclosed trading company', fixture: F6_SANCTIONS, bureau: 'FULL' as const, purpose: 'Personal expenses' , hoursAgo: 0 },
  { id: SEED.applicant.highDti, name: 'Ana Villanueva', employer: 'Sierra Telecom', fixture: HIGH_DTI, bureau: 'FULL' as const, purpose: 'Debt consolidation' , hoursAgo: 9 },
  { id: SEED.applicant.greyZone, name: 'Ramon Cruz', employer: 'Gomez Hardware (owner)', fixture: GREY_ZONE, bureau: 'FULL' as const, purpose: 'Medical expenses' , hoursAgo: 20 },
  { id: SEED.applicant.aboveLimit, name: 'Liza Fernandez', employer: 'Self-employed (architecture studio)', fixture: ABOVE_LIMIT, bureau: 'FULL' as const, purpose: 'Home extension' , hoursAgo: 7 },
];

export const APPLICANTS: Applicant[] = DEMO.map((d) => applicantFrom(d.id, d.name, d.employer, d.fixture, d.bureau));

/** Idempotent: upserts by fixed id, so running it twice leaves the same rows. */
export async function seed(ds: DataSource): Promise<void> {
  await ds.transaction(async (m) => {
    await m.upsert(Staff, [...STAFF, ENGINE], ['id']);
    await m.upsert(Product, PRODUCTS, ['id']);
    await m.upsert(Applicant, APPLICANTS, ['id']);
  });
}

/**
 * Creates the six demo applications through the real create + decision path, submitted by Paolo Tan.
 * Only when no applications exist, so a second run changes nothing.
 */
export async function seedDemoCases(ds: DataSource, applications: ApplicationService): Promise<void> {
  if ((await ds.getRepository(Application).count()) > 0) return;
  const paolo: AuthUser = { id: SEED.staff.paolo, name: 'Paolo Tan', role: Role.LOAN_OFFICER };
  const now = Date.now();
  for (const d of DEMO) {
    // Synthetic placeholder files (a minimal PDF header), one per required document type.
    const documentIds: string[] = [];
    for (const req of PRODUCTS[0].requiredDocuments) {
      const content = Buffer.from(`%PDF-1.4\n% synthetic ${req.type} for ${d.name}\n%%EOF\n`);
      const doc = await ds.getRepository(DocumentFile).save(
        ds.getRepository(DocumentFile).create({
          type: req.type,
          fileName: `${req.type.toLowerCase()}-${d.name.toLowerCase().replace(/\s+/g, '-')}.pdf`,
          contentType: 'application/pdf',
          sizeBytes: content.length,
          content,
          uploadedById: paolo.id,
          applicationId: null,
        }),
      );
      documentIds.push(doc.id);
    }
    // Backdated at insert time: activity_history is append-only, so it is never updated afterwards.
    const at = d.hoursAgo ? new Date(now - d.hoursAgo * 3_600_000) : undefined;
    await applications.create(
      {
        applicantId: d.id,
        productId: SEED.product.pl,
        amount: d.fixture.application.amountCentavos,
        tenorMonths: d.fixture.application.tenorMonths,
        purpose: d.purpose,
        documentIds,
      },
      paolo,
      at ? { at } : undefined,
    );
  }
}

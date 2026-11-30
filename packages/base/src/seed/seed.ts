import { DataSource } from 'typeorm';
import { AuthUser, Role } from '@wb-lending/core';
import { Staff } from '../staff/staff.entity';
import { DocumentType } from '../documents/document-type';
import { DocumentFile } from '../documents/document.entity';
import { Product } from '../catalog/product.entity';
import { ProductVersion } from '../configuration/product-version.entity';
import { RuleSetVersion } from '../configuration/rule-set-version.entity';
import { ALL_REFERRALS_ACTIVE } from '../configuration/config-types';
import { PL_BANDS, RULE_SET_V4 } from '../decisioning/engine/config';
import { Applicant, BureauFile } from '../catalog/applicant.entity';
import { Application, ApplicationStatus } from '../application/application.entity';
import { ApplicationService } from '../application/application.service';
import { transition } from '../application/transition';
import { InformationRequest } from '../information-request/information-request.entity';
import { SYSTEM_ACTOR } from '../decisioning/system-actor';
import {
  ABOVE_LIMIT, caseInput, F1_MARIA, F2_JOEL, F6_SANCTIONS, GREY_ZONE, HIGH_DTI,
} from '../decisioning/engine/fixtures';
import type { DecisionInput } from '../decisioning/engine/types';
import type { BureauSimulator } from '../decisioning/bureau.simulator';
import type { ReviewService } from '../review/review.service';
import type { CommitteeService } from '../review/committee/committee.service';

/** Fixed ids so tests, demos and the backoffice can reference seeded rows. */
export const SEED = {
  staff: {
    paolo: '00000000-0000-4000-8000-000000000001',
    rina: '00000000-0000-4000-8000-000000000002',
    marco: '00000000-0000-4000-8000-000000000003',
    ella: '00000000-0000-4000-8000-000000000004',
    jun: '00000000-0000-4000-8000-000000000005',
    jose: '00000000-0000-4000-8000-000000000006',
    maria: '00000000-0000-4000-8000-000000000007',
    /** Tenant administrator: configures the simulated integrations; cannot read cases. */
    leo: '00000000-0000-4000-8000-000000000009',
    /** Compliance: read-only; sees AML escalations (PRD F6). */
    diane: '00000000-0000-4000-8000-000000000010',
    /** Credit risk manager: configures products and policy with Leo (maker-checker); cannot work cases. */
    celia: '00000000-0000-4000-8000-000000000011',
  },
  /** Non-login actor that owns automated status changes. A system actor, not a person: it is a `staff` row (needed for history foreign keys) with role SYSTEM, which can never sign in. */
  engine: SYSTEM_ACTOR.id,
  product: { pl: '10000000-0000-4000-8000-000000000001', hl: '10000000-0000-4000-8000-000000000002' },
  /** PL's seeded published version v6 (rule set v4 is created by the migration); Home loan's v1. */
  productVersion: { pl6: '11000000-0000-4000-8000-000000000006', hl1: '11000000-0000-4000-8000-000000000101' },
  applicant: {
    maria: '20000000-0000-4000-8000-000000000001',
    joel: '20000000-0000-4000-8000-000000000002',
    sanctions: '20000000-0000-4000-8000-000000000003',
    highDti: '20000000-0000-4000-8000-000000000004',
    greyZone: '20000000-0000-4000-8000-000000000005',
    aboveLimit: '20000000-0000-4000-8000-000000000006',
    /** Referred, then the officer asked the borrower for more information (INFO_REQUESTED). */
    infoRequested: '20000000-0000-4000-8000-000000000007',
    /** Referred, then the officer withdrew the application (WITHDRAWN). */
    withdrawn: '20000000-0000-4000-8000-000000000008',
    /** Referred during a bureau outage: the committee demo case. */
    nina: '20000000-0000-4000-8000-000000000009',
    /** ₱4.5M home loan, REFERRED: the live committee-threshold walk-through. */
    carmen: '20000000-0000-4000-8000-000000000010',
    /** ₱3.2M home loan already recommended by Paolo, so automatically routed to committee (PENDING_COMMITTEE). */
    eduardo: '20000000-0000-4000-8000-000000000011',
    /** ₱2.5M home loan countered at ₱1.8M (still above the threshold): auto-routed to committee. */
    lourdes: '20000000-0000-4000-8000-000000000012',
    /** ₱1.5M home loan auto-routed to committee, one approval cast (Rina). */
    antonio: '20000000-0000-4000-8000-000000000013',
    /** ₱2.8M home loan auto-routed and approved by committee (2 approvals): recently resolved. */
    gloria: '20000000-0000-4000-8000-000000000014',
    /** ₱1.2M home loan countered at ₱900k: below the threshold, so it goes to an approver (PENDING_APPROVAL). */
    victor: '20000000-0000-4000-8000-000000000015',
  },
} as const;

const peso = (p: number) => p * 100;

export const STAFF: Staff[] = [
  { id: SEED.staff.paolo, name: 'Paolo Tan', role: Role.LOAN_OFFICER, approvalLimitCentavos: null, allowedGrades: [], committeeMember: false },
  { id: SEED.staff.rina, name: 'Rina Aquino', role: Role.APPROVER, approvalLimitCentavos: peso(1_000_000), allowedGrades: ['A', 'B', 'C'], committeeMember: true },
  { id: SEED.staff.marco, name: 'Marco Bautista', role: Role.LOAN_OPS, approvalLimitCentavos: null, allowedGrades: [], committeeMember: false },
  { id: SEED.staff.ella, name: 'Ella Reyes', role: Role.LOAN_OPS_SUPERVISOR, approvalLimitCentavos: null, allowedGrades: [], committeeMember: false },
  { id: SEED.staff.jose, name: 'Jose Santos', role: Role.APPROVER, approvalLimitCentavos: peso(1_000_000), allowedGrades: ['A', 'B', 'C'], committeeMember: true },
  { id: SEED.staff.maria, name: 'Maria Villareal', role: Role.APPROVER, approvalLimitCentavos: peso(1_000_000), allowedGrades: ['A', 'B', 'C'], committeeMember: true },
  { id: SEED.staff.jun, name: 'Jun Ramos', role: Role.COLLECTIONS, approvalLimitCentavos: null, allowedGrades: [], committeeMember: false },
  { id: SEED.staff.leo, name: 'Leo Santiago', role: Role.TENANT_ADMIN, approvalLimitCentavos: null, allowedGrades: [], committeeMember: false },
  { id: SEED.staff.diane, name: 'Diane Yu', role: Role.COMPLIANCE, approvalLimitCentavos: null, allowedGrades: [], committeeMember: false },
  { id: SEED.staff.celia, name: 'Celia Ortiz', role: Role.CREDIT_RISK, approvalLimitCentavos: null, allowedGrades: [], committeeMember: false },
];

const ENGINE: Staff = { id: SYSTEM_ACTOR.id, name: SYSTEM_ACTOR.name, role: Role.SYSTEM, approvalLimitCentavos: null, allowedGrades: [], committeeMember: false };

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
    coreProductRef: 'CBS-PL-001',
    declineBelow: PL_BANDS.declineBelow,
    approveFrom: PL_BANDS.approveFrom,
    ruleSetVersion: 4,
    currentVersionId: SEED.productVersion.pl6,
    requiredDocuments: [
      { type: DocumentType.GOVERNMENT_ID, label: 'Government ID' },
      { type: DocumentType.PAYSLIP, label: 'Payslip (latest month)' },
    ],
  },
  {
    // Committee-threshold demo product: every case is referred (auto-approve limit ₱0), and most amounts are above
    // the ₱1,000,000 committee threshold.
    id: SEED.product.hl,
    code: 'HL',
    name: 'Home loan',
    minAmountCentavos: peso(500_000),
    maxAmountCentavos: peso(5_000_000),
    minTenorMonths: 12,
    maxTenorMonths: 240,
    autoApproveLimitCentavos: 0,
    configVersion: 'v1',
    coreProductRef: 'CBS-HL-001',
    declineBelow: PL_BANDS.declineBelow,
    approveFrom: PL_BANDS.approveFrom,
    ruleSetVersion: 4,
    currentVersionId: SEED.productVersion.hl1,
    requiredDocuments: [
      { type: DocumentType.GOVERNMENT_ID, label: 'Government ID' },
      { type: DocumentType.PAYSLIP, label: 'Payslip (latest month)' },
    ],
  },
];

/** PL v6 as a published version: the same values as the product row above and as the constants it replaces. */
export function seedProductVersions(): ProductVersion[] {
  return PRODUCTS.map((p) => Object.assign(new ProductVersion(), {
    id: p.currentVersionId, productCode: p.code, version: Number(p.configVersion.slice(1)), status: 'PUBLISHED' as const,
    name: p.name, coreProductRef: p.coreProductRef, minAmountCentavos: p.minAmountCentavos, maxAmountCentavos: p.maxAmountCentavos,
    minTenorMonths: p.minTenorMonths, maxTenorMonths: p.maxTenorMonths, autoApproveLimitCentavos: p.autoApproveLimitCentavos,
    requiredDocuments: p.requiredDocuments, declineBelow: p.declineBelow, approveFrom: p.approveFrom, ruleSetVersion: p.ruleSetVersion,
    authorId: SYSTEM_ACTOR.id, authorName: SYSTEM_ACTOR.name, reviewerId: null, reviewerName: null, reviewNote: null,
    submittedAt: null, publishedAt: new Date(),
  }));
}

/** Rule set v4 = RULE_SET_V4 with every referral active (the migration inserts the same row). */
export function seedRuleSetV4(): RuleSetVersion {
  return Object.assign(new RuleSetVersion(), {
    version: 4, status: 'PUBLISHED' as const, minAge: RULE_SET_V4.minAge, maxAge: RULE_SET_V4.maxAge,
    dtiCapBasisPoints: RULE_SET_V4.dtiCapBasisPoints, incomeMismatchPct: RULE_SET_V4.incomeMismatchPct,
    dtiProxyGrade: RULE_SET_V4.dtiProxyGrade, referrals: { ...ALL_REFERRALS_ACTIVE },
    authorId: SYSTEM_ACTOR.id, authorName: SYSTEM_ACTOR.name, reviewerId: null, reviewerName: null, reviewNote: null,
    submittedAt: null, publishedAt: new Date(),
  });
}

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
    sanctionsMatch: f.sanctionsMatch === true,
    existingDefault: f.existingDefault,
    bureauFile,
    stableInflow: f.stableInflow,
    recentMissedPayment: f.recentMissedPayment,
  };
}

/**
 * Demo cases in display order: applicant id, input fixture (amount, tenor, facts), bureau file, and how long ago
 * the case entered its stage, so every SLA state shows (REFERRED target is 8h: Joel on track, Liza due soon,
 * Ana breached, Ramon way past; Maria's open offer waits on the borrower, so it has no SLA; Carlos is declined, so no SLA).
 */
interface DemoCase {
  id: string;
  name: string;
  employer: string;
  fixture: DecisionInput;
  bureau: BureauFile;
  purpose: string;
  hoursAgo: number;
  /** A referred case the officer then moved on: when (hours ago), after the case was created. */
  then?: { to: ApplicationStatus.INFO_REQUESTED | ApplicationStatus.WITHDRAWN; hoursAgo: number };
}

const DEMO: DemoCase[] = [
  { id: SEED.applicant.maria, name: 'Maria Santos', employer: 'Lumen Health Systems', fixture: F1_MARIA, bureau: 'FULL', purpose: 'Home renovation' , hoursAgo: 2 },
  { id: SEED.applicant.joel, name: 'Joel Reyes', employer: 'Brightline BPO Services', fixture: F2_JOEL, bureau: 'THIN', purpose: 'Small business inventory' , hoursAgo: 3 },
  { id: SEED.applicant.sanctions, name: 'Carlos Mendoza', employer: 'Undisclosed trading company', fixture: F6_SANCTIONS, bureau: 'FULL', purpose: 'Personal expenses' , hoursAgo: 0 },
  { id: SEED.applicant.highDti, name: 'Ana Villanueva', employer: 'Sierra Telecom', fixture: HIGH_DTI, bureau: 'FULL', purpose: 'Debt consolidation' , hoursAgo: 9 },
  { id: SEED.applicant.greyZone, name: 'Ramon Cruz', employer: 'Gomez Hardware (owner)', fixture: GREY_ZONE, bureau: 'FULL', purpose: 'Medical expenses' , hoursAgo: 20 },
  { id: SEED.applicant.aboveLimit, name: 'Liza Fernandez', employer: 'Self-employed (architecture studio)', fixture: ABOVE_LIMIT, bureau: 'FULL', purpose: 'Home extension' , hoursAgo: 7 },
  // Waiting on the borrower for over a day: INFO_REQUESTED has no SLA clock, so it shows no overdue marker however long it waits.
  { id: SEED.applicant.infoRequested, name: 'Teresa Lim', employer: 'Harbor Freight Logistics', fixture: F2_JOEL, bureau: 'THIN', purpose: 'Small business inventory', hoursAgo: 30, then: { to: ApplicationStatus.INFO_REQUESTED, hoursAgo: 26 } },
  { id: SEED.applicant.withdrawn, name: 'Noel Garcia', employer: 'Garcia Family Bakery (owner)', fixture: GREY_ZONE, bureau: 'FULL', purpose: 'Medical expenses', hoursAgo: 6, then: { to: ApplicationStatus.WITHDRAWN, hoursAgo: 5 } },
];

/** Home loan applicants (committee threshold): high verified income and long relationships, so they score normally. */
const CARMEN_INPUT = caseInput(4_500_000, 240, {
  dateOfBirth: '1986-08-14', yearsAsCustomer: 9, declaredMonthlyIncomeCentavos: peso(400_000),
  verifiedMonthlyIncomeCentavos: peso(400_000), existingMonthlyObligationsCentavos: peso(10_000),
});
const EDUARDO_INPUT = caseInput(3_200_000, 180, {
  dateOfBirth: '1983-02-22', yearsAsCustomer: 7, declaredMonthlyIncomeCentavos: peso(320_000),
  verifiedMonthlyIncomeCentavos: peso(320_000), existingMonthlyObligationsCentavos: peso(8_000),
});
const homeInput = (amount: number, tenor: number, dob: string, years: number, income: number) =>
  caseInput(amount, tenor, {
    dateOfBirth: dob, yearsAsCustomer: years, declaredMonthlyIncomeCentavos: peso(income),
    verifiedMonthlyIncomeCentavos: peso(income), existingMonthlyObligationsCentavos: peso(8_000),
  });
const LOURDES_INPUT = homeInput(2_500_000, 180, '1980-11-03', 11, 300_000);
const ANTONIO_INPUT = homeInput(1_500_000, 120, '1978-06-17', 12, 250_000);
const GLORIA_INPUT = homeInput(2_800_000, 180, '1984-04-09', 8, 320_000);
const VICTOR_INPUT = homeInput(1_200_000, 120, '1988-09-25', 6, 200_000);

/** Clean applicant for the committee demo case: she scores normally, so only the bureau outage makes her a referral. */
const NINA_INPUT = caseInput(100_000, 24, { dateOfBirth: '1994-05-20', yearsAsCustomer: 4 });

export const APPLICANTS: Applicant[] = [
  ...DEMO.map((d) => applicantFrom(d.id, d.name, d.employer, d.fixture, d.bureau)),
  applicantFrom(SEED.applicant.nina, 'Nina Castillo', 'Harborview Logistics', NINA_INPUT, 'FULL'),
  applicantFrom(SEED.applicant.carmen, 'Carmen Lagman', 'Lagman Dental Clinic (owner)', CARMEN_INPUT, 'FULL'),
  applicantFrom(SEED.applicant.eduardo, 'Eduardo Dizon', 'Pacific Rim Shipping', EDUARDO_INPUT, 'FULL'),
  applicantFrom(SEED.applicant.lourdes, 'Lourdes Bautista', 'Bautista Pharmacy (owner)', LOURDES_INPUT, 'FULL'),
  applicantFrom(SEED.applicant.antonio, 'Antonio Reyes', 'Metro Power Corporation', ANTONIO_INPUT, 'FULL'),
  applicantFrom(SEED.applicant.gloria, 'Gloria Mendoza', 'Mendoza Law Office (partner)', GLORIA_INPUT, 'FULL'),
  applicantFrom(SEED.applicant.victor, 'Victor Santos', 'Island Cold Storage', VICTOR_INPUT, 'FULL'),
];

/** Idempotent: upserts by fixed id, so running it twice leaves the same rows. */
export async function seed(ds: DataSource): Promise<void> {
  await ds.transaction(async (m) => {
    await m.upsert(Staff, [...STAFF, ENGINE], ['id']);
    // Configuration is created once and never overwritten: published versions and the product projection belong to
    // the maker-checker flow (a re-seed must not undo a published change). The migration already inserts rule set v4.
    await m.createQueryBuilder().insert().into(RuleSetVersion).values(seedRuleSetV4()).orIgnore().execute();
    await m.createQueryBuilder().insert().into(ProductVersion).values(seedProductVersions()).orIgnore().execute();
    await m.createQueryBuilder().insert().into(Product).values(PRODUCTS).orIgnore().execute();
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
    const created = await applications.create(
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
    if (d.then) await moveDemoCase(ds, created.id, d.then, paolo, now);
  }
}

/**
 * Moves a referred demo case to INFO_REQUESTED or WITHDRAWN through the same transition() the API uses, with the
 * history row backdated like the case itself (history is append-only, so it is written once, never updated).
 */
async function moveDemoCase(ds: DataSource, applicationId: string, step: NonNullable<DemoCase['then']>, actor: AuthUser, now: number) {
  const at = new Date(now - step.hoursAgo * 3_600_000);
  await ds.transaction(async (m) => {
    const app = await m.findOneByOrFail(Application, { id: applicationId });
    if (step.to === ApplicationStatus.INFO_REQUESTED) {
      await m.save(
        m.create(InformationRequest, {
          applicationId,
          items: [{ label: 'Payslip (latest month)' }, { label: 'Government ID' }],
          message: 'Please send your latest proof of income.',
          status: 'OPEN',
          requestedBy: actor.id,
          requestedAt: at,
        }),
      );
      await transition(m, app, ApplicationStatus.INFO_REQUESTED, actor, 'Information requested', { at });
    } else {
      await transition(m, app, ApplicationStatus.WITHDRAWN, actor, 'Application withdrawn: Borrower chose another lender', { at });
    }
  });
}

/**
 * Committee demo case (design 13): Nina Castillo is submitted while the bureau is down, so she is referred with
 * no score, and Paolo recommends approval. The case is left in PENDING_APPROVAL, where Rina's approval is blocked
 * with NO_GRADE and she routes it to committee. Created through the services; only when it does not exist yet.
 */
export async function seedCommitteeDemoCase(
  ds: DataSource,
  applications: ApplicationService,
  review: ReviewService,
  bureau: BureauSimulator,
): Promise<void> {
  if (await ds.getRepository(Application).countBy({ applicantId: SEED.applicant.nina })) return;
  const paolo: AuthUser = { id: SEED.staff.paolo, name: 'Paolo Tan', role: Role.LOAN_OFFICER };
  const content = Buffer.from('%PDF-1.4\n% synthetic document for Nina Castillo\n%%EOF\n');
  const documentIds: string[] = [];
  for (const req of PRODUCTS[0].requiredDocuments) {
    const doc = await ds.getRepository(DocumentFile).save(
      ds.getRepository(DocumentFile).create({
        type: req.type,
        fileName: `${req.type.toLowerCase()}-nina-castillo.pdf`,
        contentType: 'application/pdf',
        sizeBytes: content.length,
        content,
        uploadedById: paolo.id,
        applicationId: null,
      }),
    );
    documentIds.push(doc.id);
  }
  const previous = bureau.getMode();
  bureau.setMode('OUTAGE');
  let created;
  try {
    created = await applications.create(
      {
        applicantId: SEED.applicant.nina,
        productId: SEED.product.pl,
        amount: NINA_INPUT.application.amountCentavos,
        tenorMonths: NINA_INPUT.application.tenorMonths,
        purpose: 'Equipment purchase',
        documentIds,
      },
      paolo,
    );
  } finally {
    bureau.setMode(previous);
  }
  await review.recommend(created.id, { action: 'APPROVE', reasonCode: 'RR_OTHER', note: 'Known customer; bureau unavailable' }, paolo);
}

/**
 * Committee-threshold demo cases (committee-threshold task 3.1), through the real services, submitted by Paolo Tan:
 * Carmen Lagman's ₱4,500,000 home loan stays REFERRED for the live walk-through; Eduardo Dizon's ₱3,200,000 home loan
 * is recommended for approval, which routes it automatically to committee (PENDING_COMMITTEE, reason
 * ABOVE_COMMITTEE_THRESHOLD). Each case only when its applicant has none yet, so a second run changes nothing.
 */
export async function seedHomeLoanCases(ds: DataSource, applications: ApplicationService, review: ReviewService, committee?: CommitteeService): Promise<void> {
  const paolo: AuthUser = { id: SEED.staff.paolo, name: 'Paolo Tan', role: Role.LOAN_OFFICER };
  const cases = [
    { applicantId: SEED.applicant.carmen, name: 'Carmen Lagman', input: CARMEN_INPUT, purpose: 'House and lot purchase' },
    { applicantId: SEED.applicant.eduardo, name: 'Eduardo Dizon', input: EDUARDO_INPUT, purpose: 'Townhouse purchase', recommend: {} },
    { applicantId: SEED.applicant.lourdes, name: 'Lourdes Bautista', input: LOURDES_INPUT, purpose: 'House construction', recommend: { counter: peso(1_800_000) } },
    { applicantId: SEED.applicant.antonio, name: 'Antonio Reyes', input: ANTONIO_INPUT, purpose: 'Condominium purchase', recommend: {}, votes: ['rina'] as const },
    { applicantId: SEED.applicant.gloria, name: 'Gloria Mendoza', input: GLORIA_INPUT, purpose: 'House and lot purchase', recommend: {}, votes: ['rina', 'jose'] as const },
    { applicantId: SEED.applicant.victor, name: 'Victor Santos', input: VICTOR_INPUT, purpose: 'Home renovation', recommend: { counter: peso(900_000) } },
  ];
  for (const c of cases) {
    if (await ds.getRepository(Application).countBy({ applicantId: c.applicantId })) continue;
    const documentIds: string[] = [];
    for (const req of PRODUCTS[1].requiredDocuments) {
      const content = Buffer.from(`%PDF-1.4\n% synthetic ${req.type} for ${c.name}\n%%EOF\n`);
      const doc = await ds.getRepository(DocumentFile).save(
        ds.getRepository(DocumentFile).create({
          type: req.type,
          fileName: `${req.type.toLowerCase()}-${c.name.toLowerCase().replace(/\s+/g, '-')}.pdf`,
          contentType: 'application/pdf',
          sizeBytes: content.length,
          content,
          uploadedById: paolo.id,
          applicationId: null,
        }),
      );
      documentIds.push(doc.id);
    }
    const created = await applications.create(
      {
        applicantId: c.applicantId,
        productId: SEED.product.hl,
        amount: c.input.application.amountCentavos,
        tenorMonths: c.input.application.tenorMonths,
        purpose: c.purpose,
        documentIds,
      },
      paolo,
    );
    if (c.recommend) {
      const counter = 'counter' in c.recommend ? c.recommend.counter : undefined;
      await review.recommend(
        created.id,
        counter
          ? { action: 'COUNTER_OFFER', reasonCode: 'RR_INCOME_VERIFIED', note: 'Income supports a smaller loan', amount: counter, tenorMonths: c.input.application.tenorMonths }
          : { action: 'APPROVE', reasonCode: 'RR_INCOME_VERIFIED', note: 'Long-standing customer; income verified' },
        paolo,
      );
    }
    if ('votes' in c && c.votes && committee) {
      const names = { rina: 'Rina Aquino', jose: 'Jose Santos' } as const;
      for (const v of c.votes) {
        await committee.vote(created.id, { vote: 'APPROVE', note: 'Strong income and relationship' }, { id: SEED.staff[v], name: names[v], role: Role.APPROVER });
      }
    }
  }
}

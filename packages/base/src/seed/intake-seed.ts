import { DataSource } from 'typeorm';
import { Role } from '@wb-lending/core';
import { Applicant } from '../catalog/applicant.entity';
import { walkInApplicant } from '../catalog/walk-in';
import { ApplicationDraft } from '../application/draft.entity';
import { DRAFT_STATUS, recordDraftHistory } from '../application/draft-history.entity';
import { IntakeBatch } from '../intake/intake-batch.entity';
import { SEED } from './seed';

/** Fixed ids of the intake demo rows (3xx range, distinct from other seeds). Synthetic. */
export const INTAKE_SEED = {
  applicant: { dario: '20000000-0000-4000-8000-000000000301' },
  draft: { dario: '20000000-0000-4000-8000-000000000302' },
  batch: { darioEmail: '50000000-0000-4000-8000-000000000301' },
} as const;

/**
 * One earlier email bundle for Paolo Tan, so the intake screen has a draft from an email before the demo upload:
 * Dario Mabini, documents not yet attached. Written once (the batch and draft history are append-only).
 */
export async function seedIntakeDemo(ds: DataSource): Promise<void> {
  if (await ds.getRepository(IntakeBatch).existsBy({ id: INTAKE_SEED.batch.darioEmail })) return;
  const paolo = { id: SEED.staff.paolo, name: 'Paolo Tan', role: Role.LOAN_OFFICER };
  const source = 'Email from dario.mabini@example.com';
  await ds.transaction(async (m) => {
    await m.upsert(
      Applicant,
      {
        ...walkInApplicant({ fullName: 'Dario Mabini', dateOfBirth: '1990-09-12', employer: 'Cordillera Foods', declaredMonthlyIncome: 4_200_000, monthlyObligations: 300_000 }),
        id: INTAKE_SEED.applicant.dario,
      },
      ['id'],
    );
    await m.insert(IntakeBatch, {
      id: INTAKE_SEED.batch.darioEmail,
      kind: 'EMAIL',
      fileName: null,
      subject: 'Salary loan request',
      sender: 'dario.mabini@example.com',
      createdById: paolo.id,
      imported: 1,
      needsAttention: 0,
      rejected: [],
    });
    await m.insert(ApplicationDraft, {
      id: INTAKE_SEED.draft.dario,
      applicantId: INTAKE_SEED.applicant.dario,
      productId: SEED.product.pl,
      amountCentavos: 8_000_000,
      tenorMonths: 12,
      purpose: 'Tuition',
      source,
      flags: ['Missing document: Government ID', 'Missing document: payslip'],
      intakeBatchId: INTAKE_SEED.batch.darioEmail,
      createdById: paolo.id,
    });
    await recordDraftHistory(m, { draftId: INTAKE_SEED.draft.dario, intakeBatchId: INTAKE_SEED.batch.darioEmail, actor: paolo, action: `Imported from ${source}`, from: null, to: DRAFT_STATUS });
  });
}

import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CreditBureau, type ScreeningResult } from '@wb-lending/contracts';
import { CallRecorder } from '../admin/call-recorder';
import { Application, ApplicationStatus } from '../application/application.entity';
import { transition, type TransitionOptions } from '../application/transition';
import { Applicant } from '../catalog/applicant.entity';
import { toBands, toProductConfig, toRuleSet } from '../configuration/mappers';
import { ProductVersion } from '../configuration/product-version.entity';
import { RuleSetVersion } from '../configuration/rule-set-version.entity';
import { escalateIfSanctioned } from '../compliance/aml-escalation';
import { CREDIT_BUREAU, fetchBureauResult } from './bureau.simulator';
import { DecisionRecord } from './decision-record.entity';
import { decide } from './engine/decide';
import type { DecisionInput, DecisionResult, Outcome } from './engine/types';
import { SYSTEM_ACTOR } from './system-actor';
import { insertCheck } from '../screening/screening-checks';
import { ScreeningService } from '../screening/screening.service';

const STATUS_FOR_OUTCOME: Record<Outcome, ApplicationStatus> = {
  APPROVE: ApplicationStatus.APPROVED,
  REFER: ApplicationStatus.REFERRED,
  DECLINE: ApplicationStatus.DECLINED,
};

export interface DecideOutcome {
  record: DecisionRecord;
  /** false when a record already existed and was returned unchanged. */
  created: boolean;
}

export function recordId(reference: string): string {
  return `DR-${reference}-01`;
}

/** Decision records are stored as JSON; money in the snapshot must be a safe integer (ADR-0001 R1). */
function assertIntegerCentavos(input: DecisionInput): void {
  const amounts = [
    input.application.amountCentavos,
    input.product.autoApproveLimitCentavos,
    input.applicant.declaredMonthlyIncomeCentavos,
    input.applicant.verifiedMonthlyIncomeCentavos,
    input.applicant.existingMonthlyObligationsCentavos,
  ];
  if (!amounts.every((n) => Number.isSafeInteger(n))) throw new Error('Decision input amounts must be integer centavos');
}

export function buildDecisionInput(
  app: Application,
  applicant: Applicant,
  product: ProductVersion,
  bureau: DecisionInput['bureau'],
  decisionDate: string = new Date().toISOString().slice(0, 10),
  screening?: ScreeningResult,
): DecisionInput {
  // A screen that answered decides the sanctions fact; an unavailable one leaves it unknown (null), never false.
  const sanctionsMatch = !screening ? applicant.sanctionsMatch : screening.status === 'OK' ? screening.match : null;
  const input: DecisionInput = {
    decisionDate,
    application: { amountCentavos: app.amountCentavos, tenorMonths: app.tenorMonths },
    applicant: {
      dateOfBirth: String(applicant.dateOfBirth),
      yearsAsCustomer: applicant.yearsAsCustomer,
      declaredMonthlyIncomeCentavos: applicant.declaredMonthlyIncomeCentavos,
      verifiedMonthlyIncomeCentavos: applicant.verifiedMonthlyIncomeCentavos,
      existingMonthlyObligationsCentavos: applicant.monthlyObligationsCentavos,
      sanctionsMatch,
      existingDefault: applicant.existingDefault,
      stableInflow: applicant.stableInflow,
      recentMissedPayment: applicant.recentMissedPayment,
    },
    bureau,
    product: toProductConfig(product),
  };
  if (screening) input.screening = screening;
  return input;
}

function toRecord(app: Application, result: DecisionResult, at?: Date): DecisionRecord {
  const r = new DecisionRecord();
  if (at) r.createdAt = at;
  r.id = recordId(app.reference);
  r.applicationId = app.id;
  r.outcome = result.outcome;
  r.score = result.score?.score ?? null;
  r.grade = result.score?.grade ?? null;
  // PD % has one decimal; x100 gives integer basis points (no floats in the DB).
  r.probabilityOfDefaultBp = result.score ? Math.round(result.score.probabilityOfDefaultPct * 100) : null;
  r.ruleSetVersion = result.versions.ruleSet;
  r.scorecardVersion = result.versions.scorecard;
  r.productConfigVersion = result.versions.productConfig;
  r.ruleResults = result.ruleResults;
  r.reasons = result.reasons;
  r.triggers = result.triggers;
  r.dtiBasisPoints = result.dtiBasisPoints;
  r.inputSnapshot = result.input;
  return r;
}

@Injectable()
export class DecisioningService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Inject(CREDIT_BUREAU) private readonly bureau: CreditBureau,
    private readonly recorder: CallRecorder,
    private readonly screening: ScreeningService,
  ) {}

  /**
   * Runs the automated decision for a SUBMITTED application. Safe to call twice: an existing
   * record is returned unchanged (design D3).
   */
  async decide(applicationId: string, opts?: TransitionOptions): Promise<DecideOutcome> {
    const app = await this.ds
      .getRepository(Application)
      .findOne({ where: { id: applicationId }, relations: { applicant: true, productVersion: true } });
    if (!app) throw new NotFoundException(`Application ${applicationId} was not found.`);

    const existing = await this.ds.getRepository(DecisionRecord).findOneBy({ applicationId });
    if (existing) return { record: existing, created: false };
    if (app.status !== ApplicationStatus.SUBMITTED) {
      throw new ConflictException(`Application ${app.reference} is ${app.status} and cannot be decided.`);
    }

    // Bureau and AML screening in parallel, outside any DB transaction, so a timeout never holds a connection or lock (D2).
    const [bureau, screening] = await Promise.all([
      this.recorder.record(
        { service: 'credit-bureau', operation: 'get-file', applicationId: app.id },
        () => fetchBureauResult(this.bureau, app.applicantId),
      ),
      this.screening.screen(app.applicantId, app.id),
    ]);
    // The version the application was pinned to at creation: its limit, bands and rule set, never a later publish.
    const pinned = app.productVersion!;
    const ruleSet = await this.ds.getRepository(RuleSetVersion).findOneByOrFail({ version: pinned.ruleSetVersion });
    const input = buildDecisionInput(app, app.applicant!, pinned, bureau, undefined, screening);
    assertIntegerCentavos(input);
    const result = decide(input, toRuleSet(ruleSet), undefined, toBands(pinned));

    return this.ds.transaction(async (m) => {
      // Lock the application row: a concurrent retry waits here, then finds the record (D3).
      const locked = await m.findOne(Application, { where: { id: applicationId }, lock: { mode: 'pessimistic_write' } });
      if (!locked) throw new NotFoundException(`Application ${applicationId} was not found.`);
      const again = await m.findOneBy(DecisionRecord, { applicationId });
      if (again) return { record: again, created: false };
      if (locked.status !== ApplicationStatus.SUBMITTED) {
        throw new ConflictException(`Application ${locked.reference} is ${locked.status} and cannot be decided.`);
      }
      const record = await m.save(DecisionRecord, toRecord(locked, result, opts?.at));
      await insertCheck(m, locked.id, 'DECISION', screening, null);
      await transition(m, locked, STATUS_FOR_OUTCOME[result.outcome], SYSTEM_ACTOR, `Automated decision: ${result.outcome}`, opts);
      // PRD F6 step 2: a sanctions decline stays declined and is handed to Compliance, in this same transaction.
      await escalateIfSanctioned(m, record, result, opts);
      return { record, created: true };
    });
  }
}

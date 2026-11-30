import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { AuthUser, UnprocessableProblem } from '@wb-lending/core';
import { Applicant } from '../catalog/applicant.entity';
import { Product } from '../catalog/product.entity';
import { walkInApplicant, WalkInInput } from '../catalog/walk-in';
import { ApplicationService, claimDraftDocuments, toDraftSummary } from '../application/application.service';
import { ApplicationDraft } from '../application/draft.entity';
import { DRAFT_STATUS, recordDraftHistory } from '../application/draft-history.entity';
import { draftFlags, loanFieldFlags } from '../application/draft-flags';
import { productLimitErrors } from '../application/product-limits';
import { manilaDate } from '../collections/business-clock';
import { CsvError, missingColumns, parseCsv, rowObject } from './csv';
import { RowCustomer, RowLoan, SPREADSHEET_COLUMNS, validateRow } from './row';
import { IntakeBatch } from './intake-batch.entity';
import { EmailBundleDto } from './intake.dto';

export const MAX_SPREADSHEET_BYTES = 1024 * 1024;
export const MAX_SPREADSHEET_ROWS = 200;
export const MAX_BATCHES_LISTED = 20;

interface AcceptedRow {
  line: number;
  customer: RowCustomer;
  loan: RowLoan;
  flags: string[];
}

@Injectable()
export class IntakeService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly applications: ApplicationService,
  ) {}

  /** Design 3: every accepted row becomes a draft for the uploader; rejected rows are reported. All or nothing. */
  async importSpreadsheet(file: { originalname: string; mimetype?: string; buffer: Buffer }, actor: AuthUser) {
    const name = file.originalname || 'upload.csv';
    const isCsv = name.toLowerCase().endsWith('.csv') || file.mimetype === 'text/csv';
    if (!isCsv) throw new UnprocessableProblem('Only CSV files are accepted.', ['file must be a .csv file']);
    if (file.buffer.length > MAX_SPREADSHEET_BYTES) throw new UnprocessableProblem('The file is too large. The limit is 1 MB.');
    let parsed;
    try {
      parsed = parseCsv(file.buffer.toString('utf8'));
    } catch (e) {
      if (e instanceof CsvError) throw new UnprocessableProblem(e.message);
      throw e;
    }
    const missing = missingColumns(parsed.header, SPREADSHEET_COLUMNS);
    if (missing.length) {
      throw new UnprocessableProblem(`The file is missing column(s): ${missing.join(', ')}.`, missing.map((c) => `missing column ${c}`));
    }
    if (parsed.rows.length > MAX_SPREADSHEET_ROWS) {
      throw new UnprocessableProblem(`The file has ${parsed.rows.length} rows. The limit is ${MAX_SPREADSHEET_ROWS}.`);
    }

    const products = await this.ds.getRepository(Product).find();
    const today = manilaDate(new Date());
    const rejected: { row: number; reason: string }[] = [];
    const accepted: AcceptedRow[] = [];
    for (const r of parsed.rows) {
      const result = validateRow(rowObject(parsed.header, r.cells), products, today);
      if (result.reject !== undefined) rejected.push({ row: r.line, reason: result.reject });
      else accepted.push({ line: r.line, customer: result.customer, loan: result.loan, flags: result.flags });
    }

    const batchId = await this.ds.transaction(async (m) => {
      const batch = await m.save(
        m.create(IntakeBatch, {
          kind: 'SPREADSHEET',
          fileName: name.slice(0, 255),
          subject: null,
          sender: null,
          createdById: actor.id,
          imported: accepted.length,
          needsAttention: accepted.filter((a) => loanFieldFlags(a.flags).length > 0).length,
          rejected,
        }),
      );
      for (const a of accepted) {
        const applicantId = await this.matchOrRegister(m, {
          fullName: a.customer.fullName,
          dateOfBirth: a.customer.dateOfBirth,
          employer: a.customer.employer,
          declaredMonthlyIncome: a.customer.monthlyIncomeCentavos,
          monthlyObligations: a.customer.monthlyObligationsCentavos,
        });
        await this.insertDraft(m, actor, batch.id, `Partner spreadsheet, row ${a.line}`, { applicantId, ...a.loan, flags: a.flags });
      }
      return batch.id;
    });
    return this.batchWithDrafts(batchId, actor);
  }

  /** Design 4: one draft from an emailed bundle, validated like saving a draft. */
  async createEmailBundle(dto: EmailBundleDto, actor: AuthUser) {
    if (!!dto.applicantId === !!dto.newApplicant) throw new BadRequestException('Give either applicantId or newApplicant, not both.');
    if (dto.newApplicant) {
      if (!dto.newApplicant.fullName.trim()) throw new BadRequestException('newApplicant.fullName must not be blank');
      if (new Date(dto.newApplicant.dateOfBirth).getTime() > Date.now()) throw new BadRequestException('newApplicant.dateOfBirth must be in the past');
    }
    const [applicant, product] = await Promise.all([
      dto.applicantId ? this.ds.getRepository(Applicant).findOneBy({ id: dto.applicantId }) : Promise.resolve(null),
      dto.productId ? this.ds.getRepository(Product).findOneBy({ id: dto.productId }) : Promise.resolve(null),
    ]);
    const errors: string[] = [];
    if (dto.applicantId && !applicant) errors.push('applicantId does not match a known applicant');
    if (dto.productId && !product) errors.push('productId does not match a known product');
    if (errors.length) throw new UnprocessableProblem('Unknown applicant or product.', errors);
    if (product && dto.amount !== undefined && dto.tenorMonths !== undefined) {
      const limits = productLimitErrors(product, dto.amount, dto.tenorMonths);
      if (limits.length) throw new UnprocessableProblem(`Draft is outside product ${product.code} limits.`, limits);
    }
    const docs = await this.applications.checkDraftDocuments(dto.documentIds, actor);
    const flags = draftFlags({
      product,
      amountCentavos: dto.amount ?? null,
      tenorMonths: dto.tenorMonths ?? null,
      documentTypes: docs.map((d) => d.type),
      fallbackRequired: product ? undefined : await this.applications.allRequiredDocuments(),
    });
    const sender = dto.sender.trim();
    const draftId = await this.ds.transaction(async (m) => {
      const applicantId = dto.newApplicant
        ? (await m.save(m.create(Applicant, walkInApplicant(dto.newApplicant)))).id
        : applicant!.id;
      const batch = await m.save(
        m.create(IntakeBatch, {
          kind: 'EMAIL',
          fileName: null,
          subject: dto.subject.trim(),
          sender,
          createdById: actor.id,
          imported: 1,
          needsAttention: loanFieldFlags(flags).length ? 1 : 0,
          rejected: [],
        }),
      );
      const id = await this.insertDraft(m, actor, batch.id, `Email from ${sender}`, {
        applicantId,
        productId: product?.id ?? null,
        amountCentavos: dto.amount ?? null,
        tenorMonths: dto.tenorMonths ?? null,
        purpose: dto.purpose?.trim() || null,
        flags,
      });
      await claimDraftDocuments(m, id, dto.documentIds);
      return id;
    });
    return this.applications.getDraft(draftId, actor);
  }

  /** The actor's own batches, newest first, at most 20. */
  async listBatches(actor: AuthUser) {
    const batches = await this.ds.getRepository(IntakeBatch).find({
      where: { createdById: actor.id },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: MAX_BATCHES_LISTED,
    });
    return batches.map(toBatchView);
  }

  private async batchWithDrafts(id: string, actor: AuthUser) {
    const batch = await this.ds.getRepository(IntakeBatch).findOneByOrFail({ id, createdById: actor.id });
    const drafts = await this.ds.getRepository(ApplicationDraft).find({
      where: { intakeBatchId: id },
      relations: { applicant: true, product: true },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
    // Drafts share the batch's insert time; order by row number for a stable response.
    const rowOf = (s: string) => Number(/row (\d+)$/.exec(s)?.[1] ?? 0);
    drafts.sort((a, b) => rowOf(a.source) - rowOf(b.source));
    return { ...toBatchView(batch), drafts: drafts.map(toDraftSummary) };
  }

  /** Same full name (case-insensitive) and date of birth, or a new walk-in customer (MVP assumption). */
  private async matchOrRegister(m: EntityManager, c: WalkInInput): Promise<string> {
    const found = await m
      .getRepository(Applicant)
      .createQueryBuilder('a')
      .where('lower(a.fullName) = lower(:name) AND a.dateOfBirth = :dob', { name: c.fullName.trim(), dob: c.dateOfBirth })
      .orderBy('a.id', 'ASC')
      .getOne();
    if (found) return found.id;
    return (await m.save(m.create(Applicant, walkInApplicant(c)))).id;
  }

  private async insertDraft(
    m: EntityManager,
    actor: AuthUser,
    batchId: string,
    source: string,
    d: { applicantId: string; productId: string | null; amountCentavos: number | null; tenorMonths: number | null; purpose: string | null; flags: string[] },
  ): Promise<string> {
    const saved = await m.save(m.create(ApplicationDraft, { ...d, source, intakeBatchId: batchId, createdById: actor.id }));
    await recordDraftHistory(m, { draftId: saved.id, intakeBatchId: batchId, actor, action: `Imported from ${source}`, from: null, to: DRAFT_STATUS });
    return saved.id;
  }
}

function toBatchView(b: IntakeBatch) {
  return {
    id: b.id,
    kind: b.kind,
    fileName: b.fileName,
    subject: b.subject,
    sender: b.sender,
    imported: b.imported,
    needsAttention: b.needsAttention,
    notImported: b.rejected.length,
    rejected: b.rejected,
    createdAt: b.createdAt,
  };
}

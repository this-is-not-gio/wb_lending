import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AmlEscalation } from './aml-escalation.entity';

export function toEscalationView(e: AmlEscalation) {
  return {
    id: e.id,
    decisionRecordId: e.decisionRecordId,
    screening: e.screening,
    reasonCodes: e.reasonCodes,
    escalatedAt: e.createdAt,
  };
}

@Injectable()
export class ComplianceService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  /** Newest first. Read-only: nothing here writes. */
  async listAmlEscalations() {
    const rows = await this.ds
      .createQueryBuilder()
      .select([
        'e.id AS id', 'e.application_id AS "applicationId"', 'a.reference AS reference', 'p.full_name AS "applicantName"',
        'a.amount_centavos AS "amountCentavos"', 'e.screening AS screening', 'e.reason_codes AS "reasonCodes"',
        'e.created_at AS "escalatedAt"',
      ])
      .from('aml_escalation', 'e')
      .innerJoin('application', 'a', 'a.id = e.application_id')
      .innerJoin('applicant', 'p', 'p.id = a.applicant_id')
      .orderBy('e.created_at', 'DESC')
      .addOrderBy('a.reference', 'DESC')
      .getRawMany();
    return rows.map((r) => ({ ...r, amountCentavos: Number(r.amountCentavos) }));
  }

  async forApplication(applicationId: string) {
    const e = await this.ds.getRepository(AmlEscalation).findOneBy({ applicationId });
    return e ? toEscalationView(e) : null;
  }
}

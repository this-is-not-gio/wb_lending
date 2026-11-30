import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { ScreeningResult } from '@wb-lending/contracts';

/** One immutable AML escalation per sanctions decline (PRD F6 step 2). The database rejects UPDATE and DELETE. */
@Entity('aml_escalation')
export class AmlEscalation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'application_id', type: 'uuid', unique: true })
  applicationId: string;

  @Column({ name: 'decision_record_id', type: 'varchar' })
  decisionRecordId: string;

  @Column({ type: 'jsonb' })
  screening: ScreeningResult;

  @Column({ name: 'reason_codes', type: 'text', array: true })
  reasonCodes: string[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

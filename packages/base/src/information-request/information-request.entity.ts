import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type InformationRequestStatus = 'OPEN' | 'COMPLIED' | 'WITHDRAWN';

/** One thing the officer asked the borrower for. There is deliberately no `required` flag: every item is optional. */
export interface InformationRequestItem {
  label: string;
}

/** Rows are never deleted: closing a request only updates status and closed_*. At most one OPEN per application. */
@Entity('information_request')
export class InformationRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'application_id', type: 'uuid' })
  applicationId: string;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  items: InformationRequestItem[];

  @Column({ type: 'text', nullable: true })
  message: string | null;

  @Column({ type: 'varchar' })
  status: InformationRequestStatus;

  @Column({ name: 'requested_by', type: 'uuid' })
  requestedBy: string;

  @CreateDateColumn({ name: 'requested_at', type: 'timestamptz' })
  requestedAt: Date;

  @Column({ name: 'closed_by', type: 'uuid', nullable: true })
  closedBy: string | null;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt: Date | null;
}

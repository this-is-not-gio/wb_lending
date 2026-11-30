import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type IntakeKind = 'SPREADSHEET' | 'EMAIL';

/** One upload (spreadsheet or email bundle): the record of what happened. Never updated (DB trigger). */
@Entity('intake_batch')
export class IntakeBatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20 })
  kind: IntakeKind;

  @Column({ name: 'file_name', type: 'varchar', length: 255, nullable: true })
  fileName: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  subject: string | null;

  @Column({ type: 'varchar', length: 254, nullable: true })
  sender: string | null;

  @Column({ name: 'created_by_id', type: 'uuid' })
  createdById: string;

  @Column({ type: 'int' })
  imported: number;

  /** Imported drafts with a loan-field flag (document flags do not count). */
  @Column({ name: 'needs_attention', type: 'int', default: 0 })
  needsAttention: number;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  rejected: { row: number; reason: string }[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type ScreeningStage = 'DECISION' | 'RESCREEN' | 'MANUAL_CLEARANCE' | 'PRE_DISBURSEMENT';
export type ScreeningCheckStatus = 'OK' | 'UNAVAILABLE';

/** One AML screening result for a case (design 9). Append-only: the database rejects UPDATE and DELETE. */
@Entity('screening_check')
export class ScreeningCheck {
  /** bigint comes back from pg as a string. */
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id: string;

  @Column({ name: 'application_id', type: 'uuid' })
  applicationId: string;

  @Column({ type: 'varchar' })
  stage: ScreeningStage;

  @Column({ type: 'varchar' })
  status: ScreeningCheckStatus;

  @Column({ type: 'boolean', nullable: true })
  match: boolean | null;

  @Column({ type: 'varchar', nullable: true })
  kind: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  /** Null for the decision engine. */
  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId: string | null;

  @Column({ name: 'actor_name', type: 'varchar', nullable: true })
  actorName: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

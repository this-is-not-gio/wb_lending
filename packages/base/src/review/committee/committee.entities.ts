import { Column, CreateDateColumn, Entity, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import type { CommitteeOutcome, CommitteeVoteType } from './committee-policy';

/** Routing of a blocked approval to credit committee (one row per application). */
@Entity('committee_case')
export class CommitteeCase {
  @PrimaryColumn({ name: 'application_id', type: 'uuid' })
  applicationId: string;

  @Column({ name: 'routed_by', type: 'uuid' })
  routedBy: string;

  /** The approval refusal that justified routing: ABOVE_AUTHORITY, GRADE_NOT_ALLOWED or NO_GRADE. */
  @Column({ type: 'varchar' })
  reason: string;

  @Column({ type: 'text' })
  note: string;

  @Column({ type: 'int' })
  quorum: number;

  /** Committee members at routing time. */
  @Column({ name: 'member_count', type: 'int' })
  memberCount: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

/** One vote per member per case. Append-only: the database rejects UPDATE and DELETE. */
@Entity('committee_vote')
export class CommitteeVote {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'application_id', type: 'uuid' })
  applicationId: string;

  @Column({ name: 'member_id', type: 'uuid' })
  memberId: string;

  @Column({ type: 'varchar' })
  vote: CommitteeVoteType;

  @Column({ type: 'text', nullable: true })
  conditions: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

/** The committee's decision and minutes. Append-only: the database rejects UPDATE and DELETE. */
@Entity('committee_resolution')
export class CommitteeResolution {
  @PrimaryColumn({ name: 'application_id', type: 'uuid' })
  applicationId: string;

  @Column({ type: 'varchar' })
  outcome: CommitteeOutcome;

  @Column({ type: 'text', nullable: true })
  conditions: string | null;

  @Column({ type: 'text' })
  minutes: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

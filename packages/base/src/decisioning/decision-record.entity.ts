import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';
import type { DecisionInput, DecisionReason, RuleResult } from './engine/types';

/** One immutable record per application (ADR-0001 R4). The database rejects UPDATE and DELETE. */
@Entity('decision_record')
export class DecisionRecord {
  /** `DR-<application reference>-01`, e.g. DR-APP-00001-01. */
  @PrimaryColumn({ type: 'varchar' })
  id: string;

  @Column({ name: 'application_id', type: 'uuid', unique: true })
  applicationId: string;

  @Column({ type: 'varchar' })
  outcome: string;

  @Column({ type: 'int', nullable: true })
  score: number | null;

  @Column({ type: 'varchar', nullable: true })
  grade: string | null;

  /** Probability of default in basis points (PD % x 100) so the database holds no floats. */
  @Column({ name: 'probability_of_default_bp', type: 'int', nullable: true })
  probabilityOfDefaultBp: number | null;

  @Column({ name: 'rule_set_version', type: 'varchar' })
  ruleSetVersion: string;

  @Column({ name: 'scorecard_version', type: 'varchar' })
  scorecardVersion: string;

  @Column({ name: 'product_config_version', type: 'varchar' })
  productConfigVersion: string;

  @Column({ name: 'rule_results', type: 'jsonb' })
  ruleResults: RuleResult[];

  @Column({ type: 'jsonb' })
  reasons: DecisionReason[];

  @Column({ type: 'jsonb' })
  triggers: string[];

  @Column({ name: 'dti_basis_points', type: 'int', nullable: true })
  dtiBasisPoints: number | null;

  @Column({ name: 'input_snapshot', type: 'jsonb' })
  inputSnapshot: DecisionInput;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

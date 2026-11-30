import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { Grade } from '@wb-lending/core';
import type { ConfigStatus, Referrals } from './config-types';

/** One version of the credit-policy rule set. Several can be PUBLISHED at once: products pin the one they name. */
@Entity('rule_set_version')
export class RuleSetVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  version: number;

  @Column({ type: 'varchar' })
  status: ConfigStatus;

  @Column({ name: 'min_age', type: 'int' })
  minAge: number;

  @Column({ name: 'max_age', type: 'int' })
  maxAge: number;

  @Column({ name: 'dti_cap_bp', type: 'int' })
  dtiCapBasisPoints: number;

  @Column({ name: 'income_mismatch_pct', type: 'int' })
  incomeMismatchPct: number;

  @Column({ name: 'dti_proxy_grade', type: 'varchar' })
  dtiProxyGrade: Grade;

  @Column({ type: 'jsonb' })
  referrals: Referrals;

  @Column({ name: 'author_id', type: 'uuid' })
  authorId: string;

  @Column({ name: 'author_name', type: 'varchar' })
  authorName: string;

  @Column({ name: 'reviewer_id', type: 'uuid', nullable: true })
  reviewerId: string | null;

  @Column({ name: 'reviewer_name', type: 'varchar', nullable: true })
  reviewerName: string | null;

  @Column({ name: 'review_note', type: 'text', nullable: true })
  reviewNote: string | null;

  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt: Date | null;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

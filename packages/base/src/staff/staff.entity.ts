import { Column, Entity, PrimaryColumn } from 'typeorm';
import { bigintCentavos, Role } from '@wb-lending/core';

@Entity('staff')
export class Staff {
  @PrimaryColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'varchar' })
  role: Role;

  /** Approval authority in centavos (approvers only; enforced in review-approval). */
  @Column({ name: 'approval_limit_centavos', type: 'bigint', nullable: true, transformer: bigintCentavos })
  approvalLimitCentavos: number | null;

  /** Risk grades this approver may approve (enforced in review-approval). */
  @Column({ name: 'allowed_grades', type: 'text', array: true, default: '{}' })
  allowedGrades: string[];

  /** Votes at credit committee (enforced in the backend; seeded, not editable in the UI). */
  @Column({ name: 'committee_member', type: 'boolean', default: false })
  committeeMember: boolean;
}

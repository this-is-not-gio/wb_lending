import { Column, Entity, PrimaryColumn } from 'typeorm';
import { bigintCentavos } from '@wb-lending/core';

export type BureauFile = 'FULL' | 'THIN' | 'NONE';

/** Synthetic applicant. The flags feed the simulated services used by decisioning. */
@Entity('applicant')
export class Applicant {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'full_name' })
  fullName: string;

  @Column({ name: 'date_of_birth', type: 'date' })
  dateOfBirth: string;

  /** Declared employer (synthetic). Optional: walk-ins and the self-employed may have none. */
  @Column({ type: 'varchar', length: 200, nullable: true })
  employer: string | null;

  @Column({ name: 'declared_monthly_income_centavos', type: 'bigint', transformer: bigintCentavos })
  declaredMonthlyIncomeCentavos: number;

  @Column({ name: 'verified_monthly_income_centavos', type: 'bigint', transformer: bigintCentavos })
  verifiedMonthlyIncomeCentavos: number;

  @Column({ name: 'monthly_obligations_centavos', type: 'bigint', transformer: bigintCentavos })
  monthlyObligationsCentavos: number;

  @Column({ name: 'years_as_customer', type: 'int' })
  yearsAsCustomer: number;

  @Column({ name: 'sanctions_match', default: false })
  sanctionsMatch: boolean;

  @Column({ name: 'existing_default', default: false })
  existingDefault: boolean;

  @Column({ name: 'bureau_file', type: 'varchar' })
  bureauFile: BureauFile;

  @Column({ name: 'stable_inflow', default: false })
  stableInflow: boolean;

  @Column({ name: 'recent_missed_payment', default: false })
  recentMissedPayment: boolean;
}

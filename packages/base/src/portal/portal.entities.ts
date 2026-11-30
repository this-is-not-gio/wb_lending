import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** Consents given by the borrower when applying through the portal (design D3). */
@Entity('application_consent')
export class ApplicationConsent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'application_id', type: 'uuid' })
  applicationId: string;

  @Column({ name: 'credit_check', type: 'boolean' })
  creditCheck: boolean;

  @Column({ name: 'data_processing', type: 'boolean' })
  dataProcessing: boolean;

  @Column({ type: 'boolean' })
  terms: boolean;

  @Column({ name: 'terms_version', type: 'varchar' })
  termsVersion: string;

  @Column({ type: 'varchar' })
  channel: string;

  @CreateDateColumn({ name: 'consented_at', type: 'timestamptz' })
  consentedAt: Date;
}

/** Append-only (DB trigger): proof the borrower signed the agreement (design D9). */
@Entity('signature_certificate')
export class SignatureCertificate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'application_id', type: 'uuid' })
  applicationId: string;

  @Column({ name: 'envelope_id', type: 'varchar' })
  envelopeId: string;

  @Column({ name: 'signer_applicant_id', type: 'uuid' })
  signerApplicantId: string;

  @Column({ name: 'signer_name', type: 'varchar' })
  signerName: string;

  @Column({ name: 'signed_at', type: 'timestamptz' })
  signedAt: Date;

  @Column({ name: 'document_hash', type: 'varchar' })
  documentHash: string;

  @Column({ name: 'terms_version', type: 'varchar' })
  termsVersion: string;

  @Column({ type: 'varchar' })
  channel: string;
}

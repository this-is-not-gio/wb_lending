import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Staff } from '../staff/staff.entity';

/** An uploaded file, stored as bytea. `content` is never selected unless asked for, so lists stay light. */
@Entity('document')
export class DocumentFile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 40 })
  type: string;

  @Column({ name: 'file_name', type: 'varchar', length: 255 })
  fileName: string;

  @Column({ name: 'content_type', type: 'varchar', length: 40 })
  contentType: string;

  @Column({ name: 'size_bytes', type: 'int' })
  sizeBytes: number;

  @Column({ type: 'bytea', select: false })
  content: Buffer;

  /** Staff id, or the applicant id for a portal upload (no FK to staff). */
  @Column({ name: 'uploaded_by_id', type: 'uuid' })
  uploadedById: string;

  @ManyToOne(() => Staff, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'uploaded_by_id' })
  uploadedBy?: Staff;

  /** Set when a borrower uploaded the document through the portal (design D4). */
  @Column({ name: 'uploaded_by_applicant_id', type: 'uuid', nullable: true })
  uploadedByApplicantId: string | null;

  @CreateDateColumn({ name: 'uploaded_at', type: 'timestamptz' })
  uploadedAt: Date;

  @Index()
  @Column({ name: 'application_id', type: 'uuid', nullable: true })
  applicationId: string | null;

  /** Set while the document belongs to a saved draft; cleared when the application is created. */
  @Index()
  @Column({ name: 'draft_id', type: 'uuid', nullable: true })
  draftId: string | null;
}

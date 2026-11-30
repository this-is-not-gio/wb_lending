import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type CallOutcome = 'OK' | 'OUTAGE' | 'TIMEOUT' | 'ERROR';

/** Append-only record of a tenant administrator's configuration change (the database rejects UPDATE and DELETE). */
@Entity('admin_audit')
export class AdminAudit {
  /** bigint comes back from pg as a string. */
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id: string;

  @Column({ name: 'actor_id', type: 'uuid' })
  actorId: string;

  @Column({ name: 'actor_name', type: 'varchar' })
  actorName: string;

  @Column({ name: 'actor_role', type: 'varchar' })
  actorRole: string;

  @Column({ type: 'varchar' })
  action: string;

  @Column({ type: 'varchar' })
  target: string;

  @Column({ name: 'from_value', type: 'varchar', nullable: true })
  fromValue: string | null;

  @Column({ name: 'to_value', type: 'varchar', nullable: true })
  toValue: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

/** Append-only log of one call to a simulated external service. No request or response payloads (R9). */
@Entity('integration_call')
export class IntegrationCall {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id: string;

  @Column({ type: 'varchar' })
  service: string;

  @Column({ type: 'varchar' })
  operation: string;

  @Column({ name: 'application_id', type: 'uuid', nullable: true })
  applicationId: string | null;

  @Column({ type: 'varchar' })
  outcome: CallOutcome;

  @Column({ name: 'latency_ms', type: 'int' })
  latencyMs: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CallOutcome, IntegrationCall } from './admin.entities';

export interface CallMeta {
  service: string;
  operation: string;
  applicationId?: string | null;
}

/** Maps a returned or thrown result to a call outcome. A returned `{ status: 'UNAVAILABLE', kind }` counts as a failure. */
export function outcomeOf(result: unknown, error?: unknown): CallOutcome {
  if (error !== undefined) {
    const kind = (error as { kind?: unknown } | null)?.kind;
    return kind === 'OUTAGE' || kind === 'TIMEOUT' ? kind : 'ERROR';
  }
  const r = result as { status?: unknown; kind?: unknown } | null;
  if (r && typeof r === 'object' && r.status === 'UNAVAILABLE') {
    return r.kind === 'TIMEOUT' ? 'TIMEOUT' : 'OUTAGE';
  }
  return 'OK';
}

/**
 * Records one `integration_call` row per external call, after the call, outside any caller transaction.
 * The original result or error is returned unchanged; a failure to write the row is logged and swallowed.
 * No request or response payload is ever stored (R9).
 */
@Injectable()
export class CallRecorder {
  private readonly log = new Logger(CallRecorder.name);

  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async record<T>(meta: CallMeta, fn: () => Promise<T>): Promise<T> {
    const started = Date.now();
    let result: T;
    try {
      result = await fn();
    } catch (e) {
      await this.write(meta, outcomeOf(undefined, e ?? new Error('unknown')), started);
      throw e;
    }
    await this.write(meta, outcomeOf(result), started);
    return result;
  }

  private async write(meta: CallMeta, outcome: CallOutcome, started: number): Promise<void> {
    try {
      await this.ds.getRepository(IntegrationCall).insert({
        service: meta.service,
        operation: meta.operation,
        applicationId: meta.applicationId ?? null,
        outcome,
        latencyMs: Math.max(0, Date.now() - started),
      });
    } catch (e) {
      // Message only: never log data from the call (R9).
      this.log.error(`Could not record ${meta.service} call: ${(e as Error).message}`);
    }
  }
}

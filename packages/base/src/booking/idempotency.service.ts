import { createHash } from 'crypto';
import { HttpException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ProblemException, toProblem } from '@wb-lending/core';

export interface IdempotentResult {
  status: number;
  body: unknown;
}

/** An IN_PROGRESS record older than this is treated as crashed and may be taken over (design D4). */
export const STALE_IN_PROGRESS_SECONDS = 30;

/**
 * Idempotency keys (ADR-0001 R5, design D4). The record is inserted and committed at once, so no lock is held
 * across the request. Same key + same body replays the stored response; same key + different body is refused.
 */
@Injectable()
export class IdempotencyService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async run(
    key: string,
    endpoint: string,
    actorId: string,
    requestBody: unknown,
    url: string,
    fn: () => Promise<unknown>,
    /** Problem statuses that are returned but not stored, so the same key can be retried (e.g. 503 from an outage). */
    skipStoreStatuses: readonly number[] = [],
  ): Promise<IdempotentResult> {
    const hash = createHash('sha256').update(JSON.stringify({ actorId, body: requestBody ?? null })).digest('hex');
    const inserted: unknown[] = await this.ds.query(
      `INSERT INTO idempotency_record (key, endpoint, actor_id, request_hash, state)
       VALUES ($1, $2, $3, $4, 'IN_PROGRESS') ON CONFLICT DO NOTHING RETURNING key`,
      [key, endpoint, actorId, hash],
    );
    if (inserted.length === 0) {
      const [row] = await this.ds.query(
        `SELECT request_hash, state, status_code, response_body FROM idempotency_record WHERE key = $1 AND endpoint = $2`,
        [key, endpoint],
      );
      if (!row) return this.run(key, endpoint, actorId, requestBody, url, fn, skipStoreStatuses); // deleted between the two statements
      if (row.request_hash !== hash) {
        throw new ProblemException(422, '/problems/idempotency-key-reused', 'This Idempotency-Key was already used with a different request.', {
          title: 'Idempotency key reused',
        });
      }
      if (row.state === 'DONE') return { status: row.status_code, body: row.response_body };
      // TypeORM returns [rows, affectedCount] for UPDATE ... RETURNING.
      const [taken]: [unknown[], number] = await this.ds.query(
        `UPDATE idempotency_record SET updated_at = now()
         WHERE key = $1 AND endpoint = $2 AND state = 'IN_PROGRESS'
           AND updated_at < now() - make_interval(secs => $3) RETURNING key`,
        [key, endpoint, STALE_IN_PROGRESS_SECONDS],
      );
      if (taken.length === 0) {
        throw new ProblemException(409, '/problems/idempotency-in-progress', 'The first request with this Idempotency-Key is still running.', {
          title: 'Request in progress',
          hint: 'Wait and resend, or use a new key for a new attempt.',
        });
      }
    }

    let result: IdempotentResult;
    try {
      const out = await fn();
      result = { status: 200, body: JSON.parse(JSON.stringify(out)) };
    } catch (e) {
      if (!(e instanceof HttpException)) {
        // A bug, not a business outcome: free the key so the same request can run again.
        await this.ds.query(`DELETE FROM idempotency_record WHERE key = $1 AND endpoint = $2`, [key, endpoint]);
        throw e;
      }
      const problem = toProblem(e, url);
      result = { status: problem.status, body: problem };
      if (skipStoreStatuses.includes(problem.status)) {
        // Retryable failure: free the key instead of storing it as final.
        await this.ds.query(`DELETE FROM idempotency_record WHERE key = $1 AND endpoint = $2`, [key, endpoint]);
        return result;
      }
    }
    await this.ds.query(
      `UPDATE idempotency_record SET state = 'DONE', status_code = $3, response_body = $4::jsonb, updated_at = now()
       WHERE key = $1 AND endpoint = $2`,
      [key, endpoint, result.status, JSON.stringify(result.body)],
    );
    return result;
  }
}

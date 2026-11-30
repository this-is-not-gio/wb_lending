import { Inject, Injectable } from '@nestjs/common';
import type { AmlScreening, ScreeningResult } from '@wb-lending/contracts';
import { CallRecorder } from '../admin/call-recorder';
import { CircuitBreaker } from './circuit-breaker';
import { AML_SCREENING, fetchScreeningResult, screeningTimeoutMs } from './screening.simulator';

export const DEFAULT_SCREENING_RETRIES = 2;
/** Backoff before retry n (1-based): 200 ms, 400 ms, ... */
export const backoffMs = (n: number) => 200 * 2 ** (n - 1);

export function screeningRetries(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.SCREENING_RETRIES);
  return env.SCREENING_RETRIES !== undefined && Number.isInteger(n) && n >= 0 ? n : DEFAULT_SCREENING_RETRIES;
}

export const SCREENING_BREAKER = Symbol('SCREENING_BREAKER');

/**
 * Screening with retries, backoff and a circuit breaker (design 12). Every try is written to the call log
 * (`aml-screening` / `screen`). Never throws for outage or timeout: returns `{ status: 'UNAVAILABLE' }`.
 * Call it outside any DB transaction.
 */
@Injectable()
export class ScreeningService {
  constructor(
    @Inject(AML_SCREENING) private readonly port: AmlScreening,
    @Inject(SCREENING_BREAKER) private readonly breaker: CircuitBreaker,
    private readonly recorder: CallRecorder,
  ) {}

  async screen(applicantId: string, applicationId: string | null): Promise<ScreeningResult> {
    const meta = { service: 'aml-screening', operation: 'screen', applicationId };
    const retries = screeningRetries();
    for (let attempt = 0; ; attempt++) {
      if (this.breaker.isOpen()) {
        return this.recorder.record(meta, async (): Promise<ScreeningResult> => ({ status: 'UNAVAILABLE', kind: 'OUTAGE' }));
      }
      const result = await this.recorder.record(meta, () => fetchScreeningResult(this.port, applicantId, screeningTimeoutMs()));
      if (result.status === 'OK') {
        this.breaker.success();
        return result;
      }
      this.breaker.failure();
      if (attempt >= retries) return result;
      await new Promise((r) => setTimeout(r, backoffMs(attempt + 1)));
    }
  }

  /** Called when the administrator sets the screening mode, so a restore takes effect at once. */
  resetBreaker(): void {
    this.breaker.reset();
  }
}

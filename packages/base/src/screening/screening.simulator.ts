import { AmlScreening, SERVICE_MODES, ServiceMode, ServiceUnavailableError, type ScreeningResult } from '@wb-lending/contracts';

/** Nest injection token for the AmlScreening port (tests swap it). */
export const AML_SCREENING = Symbol('AML_SCREENING');

export const DEFAULT_SCREENING_TIMEOUT_MS = 3000;

export function isScreeningMode(value: unknown): value is ServiceMode {
  return typeof value === 'string' && (SERVICE_MODES as readonly string[]).includes(value);
}

export function screeningTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.SCREENING_TIMEOUT_MS);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_SCREENING_TIMEOUT_MS;
}

/**
 * Simulated AML / sanctions screening (ADR-0001 R6). Returns the seeded applicant's sanctions flag and never
 * calls a real provider. Mode is in memory: starts from AML_SCREENING_MODE, changed by the switch endpoint.
 */
export class ScreeningSimulator implements AmlScreening {
  private mode: ServiceMode;

  constructor(
    private readonly lookupMatch: (applicantId: string) => Promise<boolean>,
    private readonly timeoutMs: number = screeningTimeoutMs(),
    initialMode: ServiceMode = isScreeningMode(process.env.AML_SCREENING_MODE) ? process.env.AML_SCREENING_MODE : 'NORMAL',
  ) {
    this.mode = initialMode;
  }

  getMode(): ServiceMode {
    return this.mode;
  }

  setMode(mode: ServiceMode): void {
    this.mode = mode;
  }

  async screen(applicantId: string): Promise<{ match: boolean }> {
    if (this.mode === 'OUTAGE') throw new ServiceUnavailableError('AML screening outage (simulated)');
    if (this.mode === 'TIMEOUT') {
      // Never answers within the timeout; the caller's race gives up first. unref so it cannot hold the process.
      await new Promise<void>((resolve) => setTimeout(resolve, this.timeoutMs * 4 + 1000).unref());
      throw new ServiceUnavailableError('AML screening timeout (simulated)', 'TIMEOUT');
    }
    return { match: await this.lookupMatch(applicantId) };
  }
}

/**
 * Screens with a timeout race and turns outage/timeout into `{ status: 'UNAVAILABLE', kind }`. Any other
 * error is rethrown. Runs outside any DB transaction, like fetchBureauResult.
 */
export async function fetchScreeningResult(
  port: AmlScreening,
  applicantId: string,
  timeoutMs: number = screeningTimeoutMs(),
): Promise<ScreeningResult> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ServiceUnavailableError('AML screening timeout', 'TIMEOUT')), timeoutMs);
  });
  try {
    const { match } = await Promise.race([port.screen(applicantId), timeout]);
    return { status: 'OK', match };
  } catch (e) {
    if (e instanceof ServiceUnavailableError) return { status: 'UNAVAILABLE', kind: e.kind };
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

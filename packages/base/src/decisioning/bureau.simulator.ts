import {
  BUREAU_MODES, BureauFileType, BureauMode, BureauUnavailableError, CreditBureau,
} from '@wb-lending/contracts';
import type { BureauResult } from './engine/types';

/** Nest injection token for the CreditBureau port (tests swap it). */
export const CREDIT_BUREAU = Symbol('CREDIT_BUREAU');

export const DEFAULT_BUREAU_TIMEOUT_MS = 2000;

export function isBureauMode(value: unknown): value is BureauMode {
  return typeof value === 'string' && (BUREAU_MODES as readonly string[]).includes(value);
}

export function bureauTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.BUREAU_TIMEOUT_MS);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_BUREAU_TIMEOUT_MS;
}

/**
 * Simulated credit bureau (ADR-0001 R6). Reads the seeded applicant's file type and never calls a real
 * provider. Mode is in memory: starts from BUREAU_MODE, changed by the switch endpoint, lasts until restart.
 */
export class BureauSimulator implements CreditBureau {
  private mode: BureauMode;

  constructor(
    private readonly lookupFileType: (applicantId: string) => Promise<BureauFileType>,
    private readonly timeoutMs: number = bureauTimeoutMs(),
    initialMode: BureauMode = isBureauMode(process.env.BUREAU_MODE) ? process.env.BUREAU_MODE : 'NORMAL',
  ) {
    this.mode = initialMode;
  }

  getMode(): BureauMode {
    return this.mode;
  }

  setMode(mode: BureauMode): void {
    this.mode = mode;
  }

  async getFile(applicantId: string): Promise<{ fileType: BureauFileType }> {
    if (this.mode === 'OUTAGE') throw new BureauUnavailableError('Credit bureau outage (simulated)');
    if (this.mode === 'TIMEOUT') {
      // Never answers within the timeout; the caller's race gives up first. unref so it cannot hold the process.
      await new Promise<void>((resolve) => setTimeout(resolve, this.timeoutMs * 4 + 1000).unref());
      throw new BureauUnavailableError('Credit bureau timeout (simulated)', 'TIMEOUT');
    }
    return { fileType: await this.lookupFileType(applicantId) };
  }
}

/**
 * Calls the bureau with a timeout race and converts every failure (outage, timeout) into the
 * `UNAVAILABLE` value the engine understands. Runs outside any DB transaction (design D2).
 */
export async function fetchBureauResult(
  bureau: CreditBureau,
  applicantId: string,
  timeoutMs: number = bureauTimeoutMs(),
): Promise<BureauResult> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new BureauUnavailableError('Credit bureau timeout', 'TIMEOUT')), timeoutMs);
  });
  try {
    const { fileType } = await Promise.race([bureau.getFile(applicantId), timeout]);
    return { status: 'OK', fileType };
  } catch (e) {
    if (e instanceof BureauUnavailableError) return { status: 'UNAVAILABLE', kind: e.kind };
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

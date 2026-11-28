/** Bureau file types the simulated credit bureau can return. */
export type BureauFileType = 'FULL' | 'THIN' | 'NONE';

/** Thrown by a credit bureau adapter when it cannot answer (outage or timeout). */
export class BureauUnavailableError extends Error {
  constructor(message = 'Credit bureau unavailable') {
    super(message);
    this.name = 'BureauUnavailableError';
  }
}

/** Port for the credit bureau (ADR-0001 R6). Simulated in-app; never a real provider. */
export interface CreditBureau {
  getFile(applicantId: string): Promise<{ fileType: BureauFileType }>;
}

/** Failure-injection modes of the simulated bureau. */
export const BUREAU_MODES = ['NORMAL', 'OUTAGE', 'TIMEOUT'] as const;
export type BureauMode = (typeof BUREAU_MODES)[number];

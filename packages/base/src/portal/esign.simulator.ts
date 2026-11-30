import { ESign, ESignRequest, ESignResult, ServiceMode } from '@wb-lending/contracts';
import { isServiceMode, referenceDigits, Switchable } from '../booking/simulators/simulators';

/** Nest injection token for the e-sign port (tests swap it; the switch endpoint always drives the simulator). */
export const ESIGN = Symbol('ESIGN');

/**
 * Simulated e-signature service with the same NORMAL / OUTAGE / TIMEOUT switch as the other simulators.
 * Keyed by envelope reference, so a repeat returns the original envelope. In memory only (documented limitation).
 */
export class ESignSimulator extends Switchable implements ESign {
  private readonly envelopes = new Map<string, ESignResult>();
  private calls = 0;

  constructor(initial: ServiceMode = isServiceMode(process.env.ESIGN_MODE) ? process.env.ESIGN_MODE : 'NORMAL') {
    super('E-signature', initial);
  }

  /** Number of sign calls that reached the service while healthy (for tests). */
  get callCount(): number {
    return this.calls;
  }

  async sign(req: ESignRequest): Promise<ESignResult> {
    await this.checkMode();
    this.calls += 1;
    let result = this.envelopes.get(req.envelopeRef);
    if (!result) {
      result = { envelopeId: `SIM-ENV-${referenceDigits(req.envelopeRef)}`, signedAt: new Date().toISOString() };
      this.envelopes.set(req.envelopeRef, result);
    }
    return result;
  }
}

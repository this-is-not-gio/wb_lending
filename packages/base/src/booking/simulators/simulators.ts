import {
  CoreBanking, Disbursement, OpenAccountRequest, PayRequest, RestructureAccountRequest, SERVICE_MODES, ServiceMode, ServiceUnavailableError,
} from '@wb-lending/contracts';

/** Nest injection tokens for the ports (tests swap them; the switch endpoints always drive the simulators). */
export const CORE_BANKING = Symbol('CORE_BANKING');
export const DISBURSEMENT = Symbol('DISBURSEMENT');

export const DEFAULT_SERVICE_TIMEOUT_MS = 2000;

export function isServiceMode(value: unknown): value is ServiceMode {
  return typeof value === 'string' && (SERVICE_MODES as readonly string[]).includes(value);
}

/** How long booking waits for core banking or disbursement (CORE_TIMEOUT_MS, default 2000). Read per call. */
export function serviceTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.CORE_TIMEOUT_MS);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_SERVICE_TIMEOUT_MS;
}

/** Digits of an application reference or account number: APP-00001 / LN-00001 -> 00001. */
export function referenceDigits(ref: string): string {
  return ref.replace(/\D/g, '');
}

export abstract class Switchable {
  protected mode: ServiceMode;
  constructor(protected readonly label: string, initial: ServiceMode) {
    this.mode = initial;
  }

  getMode(): ServiceMode {
    return this.mode;
  }

  setMode(mode: ServiceMode): void {
    this.mode = mode;
  }

  /** OUTAGE fails at once; TIMEOUT never answers in time (unref so it cannot hold the process). */
  protected async checkMode(): Promise<void> {
    if (this.mode === 'OUTAGE') throw new ServiceUnavailableError(`${this.label} outage (simulated)`);
    if (this.mode === 'TIMEOUT') {
      await new Promise<void>((resolve) => setTimeout(resolve, serviceTimeoutMs() * 4 + 1000).unref());
      throw new ServiceUnavailableError(`${this.label} timeout (simulated)`, 'TIMEOUT');
    }
  }
}

/** Simulated core banking. State is in memory, so a restart forgets accounts (documented limitation). */
export class CoreBankingSimulator extends Switchable implements CoreBanking {
  private readonly accounts = new Map<string, string>();
  private readonly restructures = new Map<string, string>();

  constructor(initial: ServiceMode = isServiceMode(process.env.CORE_BANKING_MODE) ? process.env.CORE_BANKING_MODE : 'NORMAL') {
    super('Core banking', initial);
  }

  async openAccount(req: OpenAccountRequest): Promise<{ accountNumber: string }> {
    await this.checkMode();
    let accountNumber = this.accounts.get(req.applicationRef);
    if (!accountNumber) {
      accountNumber = `LN-${referenceDigits(req.applicationRef)}`;
      this.accounts.set(req.applicationRef, accountNumber);
    }
    return { accountNumber };
  }

  /** Number of distinct restructures recorded (for tests). */
  get restructureCount(): number {
    return this.restructures.size;
  }

  /** Idempotent per `restructureRef`: a repeat returns the original confirmation. */
  async restructureAccount(req: RestructureAccountRequest): Promise<{ confirmation: string }> {
    await this.checkMode();
    let confirmation = this.restructures.get(req.restructureRef);
    if (!confirmation) {
      confirmation = `RS-${req.restructureRef}`;
      this.restructures.set(req.restructureRef, confirmation);
    }
    return { confirmation };
  }
}

/** Simulated disbursement. Keyed by loan account number: one payout per account. */
export class DisbursementSimulator extends Switchable implements Disbursement {
  private readonly payouts = new Map<string, string>();

  constructor(initial: ServiceMode = isServiceMode(process.env.DISBURSEMENT_MODE) ? process.env.DISBURSEMENT_MODE : 'NORMAL') {
    super('Disbursement', initial);
  }

  /** Number of distinct payouts recorded (for tests). */
  get payoutCount(): number {
    return this.payouts.size;
  }

  async pay(req: PayRequest): Promise<{ reference: string }> {
    await this.checkMode();
    let reference = this.payouts.get(req.loanAccountNumber);
    if (!reference) {
      reference = `DSB-${referenceDigits(req.loanAccountNumber)}`;
      this.payouts.set(req.loanAccountNumber, reference);
    }
    return { reference };
  }
}

/** Calls a service with a timeout race; any failure becomes a ServiceUnavailableError. Outside any DB transaction. */
export async function callWithTimeout<T>(
  label: string,
  call: () => Promise<T>,
  timeoutMs: number = serviceTimeoutMs(),
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ServiceUnavailableError(`${label} timeout`, 'TIMEOUT')), timeoutMs);
  });
  try {
    return await Promise.race([call(), timeout]);
  } catch (e) {
    if (e instanceof ServiceUnavailableError) throw e;
    throw new ServiceUnavailableError(`${label} unavailable`);
  } finally {
    clearTimeout(timer);
  }
}

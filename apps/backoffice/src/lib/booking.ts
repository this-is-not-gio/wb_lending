import { formatCentavos } from './money';
import type { BookingRequest, InstallmentView, ProblemDetails, Role } from './types';

/** One schedule row formatted for display; amounts stay integer centavos until formatted. */
export interface ScheduleRow {
  number: number;
  dueDate: string;
  principal: string;
  interest: string;
  total: string;
}

export function scheduleRows(schedule: InstallmentView[]): ScheduleRow[] {
  return schedule.map((i) => ({
    number: i.number,
    dueDate: i.dueDate,
    principal: formatCentavos(i.principalCentavos),
    interest: formatCentavos(i.interestCentavos),
    total: formatCentavos(i.totalCentavos),
  }));
}

/** Sum of installments in centavos (must equal the loan account's total repayable). */
export function scheduleTotal(schedule: InstallmentView[]): number {
  return schedule.reduce((sum, i) => sum + i.totalCentavos, 0);
}

export interface KeyStore {
  get(action: string): string | null;
  set(action: string, key: string): void;
  delete(action: string): void;
}

/** Pending keys for one application, kept in sessionStorage. Unavailable storage degrades to per-instance keys. */
export function sessionKeyStore(applicationId: string): KeyStore {
  const name = (action: string) => `wb:idem:${applicationId}:${action}`;
  const safe = <T,>(fn: () => T, fallback: T): T => {
    try { return fn(); } catch { return fallback; }
  };
  return {
    get: (a) => safe(() => sessionStorage.getItem(name(a)), null),
    set: (a, k) => safe(() => sessionStorage.setItem(name(a), k), undefined),
    delete: (a) => safe(() => sessionStorage.removeItem(name(a)), undefined),
  };
}

/**
 * One Idempotency-Key per user action. The same key is reused while the same action is resubmitted after a
 * transport failure (the server may or may not have seen it); any real response settles the action, and a
 * retry always takes a fresh key.
 */
export class IdempotencyKeys {
  private readonly keys = new Map<string, string>();

  /** `store` keeps pending keys outside this instance, so the case page and the Booking screen show and send the same key. */
  constructor(
    private readonly generate: () => string = () => crypto.randomUUID(),
    private readonly store: KeyStore | null = null,
  ) {}

  /** Key for an action: the pending one if the last attempt never got a response, else a new one. */
  keyFor(action: string): string {
    let key = this.keys.get(action) ?? this.store?.get(action) ?? undefined;
    if (!key) key = this.generate();
    this.keys.set(action, key);
    this.store?.set(action, key);
    return key;
  }

  /** The action got a definitive response (success or refusal): the next submit is a new action. */
  settle(action: string): void {
    this.keys.delete(action);
    this.store?.delete(action);
  }

  /** Force a new key for the next submit (the Retry button). */
  renew(action: string): string {
    this.keys.delete(action);
    this.store?.delete(action);
    return this.keyFor(action);
  }
}

/** True when the call never reached the API, so the same key should be resent. */
export function isTransportFailure(problem: Pick<ProblemDetails, 'status' | 'title' | 'type'>): boolean {
  return problem.status === 503 && problem.title === 'API unavailable' && !problem.type;
}

/** Whether BookingActions renders anything for this role and status (the page then places Open case itself when it does not). */
export function hasBookingAction(role: Role, status: string, bookingRequest: BookingRequest | null): boolean {
  const showPrepare = role === 'LOAN_OPS' && status === 'SIGNED';
  const showCheck = role === 'LOAN_OPS_SUPERVISOR' && status === 'PENDING_CHECKER';
  const rejected = status === 'SIGNED' && bookingRequest?.status === 'REJECTED';
  const failed = status === 'PENDING_CHECKER' && Boolean(bookingRequest?.lastError);
  return rejected || failed || showPrepare || showCheck;
}

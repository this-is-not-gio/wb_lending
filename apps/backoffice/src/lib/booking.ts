import { formatCentavos } from './money';
import type { InstallmentView, ProblemDetails } from './types';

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

/**
 * One Idempotency-Key per user action. The same key is reused while the same action is resubmitted after a
 * transport failure (the server may or may not have seen it); any real response settles the action, and a
 * retry always takes a fresh key.
 */
export class IdempotencyKeys {
  private readonly keys = new Map<string, string>();

  constructor(private readonly generate: () => string = () => crypto.randomUUID()) {}

  /** Key for an action: the pending one if the last attempt never got a response, else a new one. */
  keyFor(action: string): string {
    let key = this.keys.get(action);
    if (!key) {
      key = this.generate();
      this.keys.set(action, key);
    }
    return key;
  }

  /** The action got a definitive response (success or refusal): the next submit is a new action. */
  settle(action: string): void {
    this.keys.delete(action);
  }

  /** Force a new key for the next submit (the Retry button). */
  renew(action: string): string {
    this.keys.delete(action);
    return this.keyFor(action);
  }
}

/** True when the call never reached the API, so the same key should be resent. */
export function isTransportFailure(problem: Pick<ProblemDetails, 'status' | 'title' | 'type'>): boolean {
  return problem.status === 503 && problem.title === 'API unavailable' && !problem.type;
}

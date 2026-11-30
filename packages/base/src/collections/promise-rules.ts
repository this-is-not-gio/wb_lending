import { daysBetween } from './dpd';

/**
 * Promise-to-pay rules (LND-CLX-004). Pure functions of the loan's overdue amount, the business date and the latest
 * promise, so they are unit tested without a database. Dates are YYYY-MM-DD (Asia/Manila); money is integer centavos.
 */

export const PROMISE_MAX_DAYS = 14;

export type PromiseStatus = 'OPEN' | 'KEPT' | 'BROKEN';

export interface PromiseView {
  id: string;
  amountCentavos: number;
  payBy: string;
  status: PromiseStatus;
  recordedAt: string;
  recordedByName: string | null;
}

export interface RecordPromiseBody {
  amountCentavos: number;
  payBy: string;
}

/** Latest promise on a queue row. */
export interface QueuePromise {
  amountCentavos: number;
  payBy: string;
  status: PromiseStatus;
}

/**
 * KEPT once the overdue amount has come down by at least the promised amount since it was recorded; otherwise BROKEN
 * after payBy has passed; otherwise OPEN. Derived on read, never stored.
 */
export function promiseStatus(input: {
  amount: number;
  payBy: string;
  overdueAtPromise: number;
  overdueNow: number;
  businessDate: string;
}): PromiseStatus {
  if (input.overdueAtPromise - input.overdueNow >= input.amount) return 'KEPT';
  if (input.payBy < input.businessDate) return 'BROKEN';
  return 'OPEN';
}

export type PromiseRefusal = 'NOT_DELINQUENT' | 'PROMISE_OPEN' | 'PROMISE_AMOUNT' | 'PROMISE_DATE';

/** Checks in order not-delinquent, promise-open, promise-amount, promise-date; the first refusal wins. */
export function promiseRules(input: {
  dpd: number;
  overdue: number;
  amount: number;
  payBy: string;
  businessDate: string;
  latestStatus: PromiseStatus | null;
}): PromiseRefusal | null {
  if (input.dpd <= 0) return 'NOT_DELINQUENT';
  if (input.latestStatus === 'OPEN') return 'PROMISE_OPEN';
  if (input.amount <= 0 || input.amount > input.overdue) return 'PROMISE_AMOUNT';
  const days = daysBetween(input.businessDate, input.payBy);
  if (days < 0 || days > PROMISE_MAX_DAYS) return 'PROMISE_DATE';
  return null;
}

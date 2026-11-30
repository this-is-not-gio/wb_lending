import { Injectable } from '@nestjs/common';

const MANILA_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' });

/** YYYY-MM-DD of an instant in Asia/Manila. */
export function manilaDate(at: Date): string {
  return MANILA_DATE.format(at);
}

export const CLOCK_REAL = 'REAL';

export interface ClockState {
  now: string;
  businessDate: string;
  overridden: boolean;
}

/**
 * Business date-time for collections. A demo time control, not an external-service port, so it has no
 * failure switch (ADR-0001 R6 does not apply). The override lives in memory, like the simulator switches.
 */
@Injectable()
export class BusinessClock {
  private override: Date | null = null;

  now(): Date {
    return this.override ? new Date(this.override) : new Date();
  }

  businessDate(): string {
    return manilaDate(this.now());
  }

  /** ISO 8601 date-time sets the override; null clears it. Throws on an invalid value, leaving the clock unchanged. */
  set(value: string | null): void {
    if (value === null) {
      this.override = null;
      return;
    }
    if (!BusinessClock.isValid(value)) throw new InvalidClockValueError(value);
    this.override = new Date(Date.parse(value));
  }

  static isValid(value: unknown): value is string {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value));
  }

  /** Console mode: the override as ISO 8601, or `REAL` (design 7.1). */
  mode(): string {
    return this.override ? this.override.toISOString() : CLOCK_REAL;
  }

  state(): ClockState {
    return { now: this.now().toISOString(), businessDate: this.businessDate(), overridden: this.override !== null };
  }
}

export class InvalidClockValueError extends Error {
  constructor(value: unknown) {
    super(`"${String(value)}" is not an ISO 8601 date-time`);
  }
}

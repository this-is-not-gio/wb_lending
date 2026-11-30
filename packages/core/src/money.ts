import Decimal from 'decimal.js';

/**
 * Money is integer centavos (ADR-0001 R1). decimal.js is only for intermediate
 * rate maths; results are rounded half-up to whole centavos.
 */
export type Centavos = number;

export class MoneyError extends Error {}

/** Invalid input to a pure domain function (e.g. a malformed date). Mapped to 422; a bare RangeError stays a 500. */
export class InputRangeError extends RangeError {}

export function assertCentavos(value: number, label = 'amount'): Centavos {
  if (!Number.isSafeInteger(value)) {
    throw new MoneyError(`${label} must be a safe integer number of centavos, got ${value}`);
  }
  return value;
}

export function add(...values: Centavos[]): Centavos {
  return assertCentavos(values.reduce((s, v) => s + assertCentavos(v), 0), 'sum');
}

export function subtract(a: Centavos, b: Centavos): Centavos {
  return assertCentavos(assertCentavos(a) - assertCentavos(b), 'difference');
}

/** amount x rate, rounded half-up to a whole centavo. */
export function multiplyRate(amount: Centavos, rate: Decimal.Value): Centavos {
  return roundHalfUp(new Decimal(assertCentavos(amount)).times(rate));
}

export function roundHalfUp(value: Decimal.Value): Centavos {
  return assertCentavos(new Decimal(value).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber());
}

/** Split total into n integer parts; the remainder goes to the last part (ADR-0001 R2). */
export function allocateEvenly(total: Centavos, parts: number): Centavos[] {
  assertCentavos(total, 'total');
  if (!Number.isInteger(parts) || parts < 1) throw new MoneyError('parts must be a positive integer');
  const base = Math.floor(total / parts);
  const result = Array<Centavos>(parts).fill(base);
  result[parts - 1] = total - base * (parts - 1);
  return result;
}

/** TypeORM transformer: Postgres bigint (string) <-> safe integer number. */
export const bigintCentavos = {
  to: (value?: number | null) => (value == null ? value : assertCentavos(value)),
  from: (value?: string | null) => {
    if (value == null) return value;
    const n = Number(value);
    if (!Number.isSafeInteger(n)) throw new MoneyError(`bigint ${value} exceeds safe integer range`);
    return n;
  },
};

/** 15000000 -> "₱150,000.00". Pure integer/string maths, no float division. */
export function formatCentavos(centavos: Centavos): string {
  assertCentavos(centavos);
  const abs = Math.abs(centavos);
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const frac = (abs % 100).toString().padStart(2, '0');
  return `${centavos < 0 ? '-' : ''}₱${whole}.${frac}`;
}

export type PesoParse = { ok: true; centavos: Centavos } | { ok: false; reason: string };

/**
 * Parses a peso amount written by a person or a partner file ("120000.50", "120,000.50") into integer centavos.
 * decimal.js does the scaling, so no float ever holds the amount. More than 2 decimals, signs and junk are invalid.
 */
export function parsePesos(text: string): PesoParse {
  const raw = (text ?? '').trim();
  if (!raw) return { ok: false, reason: 'missing' };
  if (!/^(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(raw)) return { ok: false, reason: 'not a peso amount' };
  const value = new Decimal(raw.replace(/,/g, ''));
  if (value.decimalPlaces() > 2) return { ok: false, reason: 'more than 2 decimal places' };
  const centavos = value.times(100);
  if (!centavos.lte(Number.MAX_SAFE_INTEGER)) return { ok: false, reason: 'too large' };
  return { ok: true, centavos: centavos.toNumber() };
}

/** 2000000 -> "₱20,000"; 2000050 -> "₱20,000.50". For short messages such as limit flags. */
export function formatPesosShort(centavos: Centavos): string {
  const full = formatCentavos(centavos);
  return full.endsWith('.00') ? full.slice(0, -3) : full;
}

/**
 * Money helpers. All amounts are integer centavos; pesos only exist as user-typed strings.
 * Conversion is pure string parsing, never float multiplication.
 */
const PESO_PATTERN = /^\d+(\.\d{1,2})?$/;

export function isValidPesoString(input: string): boolean {
  return PESO_PATTERN.test(input.replace(/,/g, '').trim());
}

/** "1,500.5" -> 150050. Throws on non-numeric, negative, or more than 2 decimals. */
export function pesosToCentavos(input: string): number {
  const s = input.replace(/,/g, '').trim();
  if (!PESO_PATTERN.test(s)) {
    throw new Error(`Invalid peso amount: "${input}" (digits with up to 2 decimals)`);
  }
  const [whole, frac = ''] = s.split('.');
  const centavos = BigInt(whole) * 100n + BigInt(frac.padEnd(2, '0'));
  if (centavos > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Amount too large');
  return Number(centavos);
}

/** 15000000 -> "₱150,000.00" */
export function formatCentavos(centavos: number): string {
  if (!Number.isSafeInteger(centavos)) throw new Error('Centavos must be a safe integer');
  const negative = centavos < 0;
  const abs = Math.abs(centavos);
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const frac = (abs % 100).toString().padStart(2, '0');
  return `${negative ? '-' : ''}₱${whole}.${frac}`;
}

/** 8500000 -> "85000.00" (for prefilling a peso input; no thousands separators). */
export function centavosToPesos(centavos: number): string {
  if (!Number.isSafeInteger(centavos) || centavos < 0) throw new Error('Centavos must be a non-negative safe integer');
  return `${Math.floor(centavos / 100)}.${(centavos % 100).toString().padStart(2, '0')}`;
}

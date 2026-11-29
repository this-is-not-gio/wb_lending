import type { Bucket } from './dpd';

/** Fixed collection strategy by bucket (LND-CLX-002). Read-only: changing it is a code change. */
export const STRATEGY: Readonly<Record<Bucket, string>> = Object.freeze({
  '1-30': 'Call borrower',
  '31-60': 'Call and request promise to pay',
  '61-90': 'Escalate: offer restructuring',
  '90+': 'Review for write-off',
});

export function nextAction(b: Bucket): string {
  return STRATEGY[b];
}

import type { ScreeningView } from './types';

/** One-line, staff-facing text for a stored screening result. */
export function screeningText(s: ScreeningView): string {
  if (s.status === 'OK') return s.match ? 'Sanctions match' : 'No match';
  return `Screening unavailable (${s.kind.toLowerCase()})`;
}

const REASON_LABELS: Record<string, string> = {
  KO_SANCTIONS: 'Sanctions match',
};

/** Plain-language label for a decision reason code; unknown codes are shown as given. */
export function reasonText(code: string): string {
  return REASON_LABELS[code] ?? code;
}

import type { ScreeningView } from './types';

/** One-line, staff-facing text for a stored screening result. */
export function screeningText(s: ScreeningView): string {
  if (s.status === 'OK') return s.match ? 'Sanctions match' : 'No match';
  return `Screening unavailable (${s.kind.toLowerCase()})`;
}

export type GradeTone = 'success' | 'info' | 'warning' | 'orange' | 'danger' | 'none';

const TONES: Record<string, GradeTone> = { A: 'success', B: 'success', C: 'warning', D: 'orange', E: 'danger' };

/** Tone for a risk grade A (best) to E (worst); anything else, or no grade, is neutral. */
export function gradeTone(grade: string | null): GradeTone {
  return (grade && TONES[grade.toUpperCase()]) || 'none';
}

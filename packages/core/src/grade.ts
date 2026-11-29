/** Risk grade A (best) to E. Lives in core so review, booking and the engine share one definition. */
export type Grade = 'A' | 'B' | 'C' | 'D' | 'E';
export const GRADES: readonly Grade[] = ['A', 'B', 'C', 'D', 'E'];

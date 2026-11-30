import type { DraftSummary } from './types';

/** Drafts with extraction flags (missing or out-of-limit fields, missing documents) still need the officer's attention. */
export function unresolvedDrafts(drafts: DraftSummary[]): number {
  return drafts.filter((d) => d.flags.length > 0).length;
}

import { describe, expect, it } from 'vitest';
import { unresolvedDrafts } from './intake-badge';
import type { DraftSummary } from './types';

const d = (flags: string[]) => ({ flags }) as DraftSummary;

describe('unresolvedDrafts', () => {
  it('counts only drafts that still have flags', () => {
    expect(unresolvedDrafts([d([]), d(['Amount missing']), d(['No documents', 'Over limit'])])).toBe(2);
  });
  it('is zero with no drafts or only complete ones', () => {
    expect(unresolvedDrafts([])).toBe(0);
    expect(unresolvedDrafts([d([])])).toBe(0);
  });
});

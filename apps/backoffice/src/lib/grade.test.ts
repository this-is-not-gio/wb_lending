import { describe, expect, it } from 'vitest';
import { gradeTone } from './grade';

describe('gradeTone', () => {
  it('runs from green at A to red at E', () => {
    expect(['A', 'B', 'C', 'D', 'E'].map(gradeTone)).toEqual(['success', 'success', 'warning', 'orange', 'danger']);
  });
  it('is neutral with no or an unknown grade', () => {
    expect(gradeTone(null)).toBe('none');
    expect(gradeTone('Z')).toBe('none');
  });
});

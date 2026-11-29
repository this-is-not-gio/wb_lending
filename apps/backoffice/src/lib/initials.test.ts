import { describe, expect, it } from 'vitest';
import { initials } from './initials';

describe('initials', () => {
  it('uses first and last initial', () => {
    expect(initials('Paolo Tan')).toBe('PT');
    expect(initials('Ella Marie Reyes')).toBe('ER');
  });
  it('handles a single name and blanks', () => {
    expect(initials('rina')).toBe('R');
    expect(initials('   ')).toBe('?');
  });
});

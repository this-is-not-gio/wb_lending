import { describe, expect, it } from 'vitest';
import { bankInitials } from './config';

describe('bankInitials', () => {
  it('Initials from name', () => expect(bankInitials('Kalinaw Bank')).toBe('KB'));
  it('One-word name', () => expect(bankInitials('Kalinaw')).toBe('KA'));
  it('Extra whitespace and lowercase', () => expect(bankInitials('  white  bank ltd ')).toBe('WB'));
});

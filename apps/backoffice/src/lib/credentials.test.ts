import { describe, expect, it } from 'vitest';
import { DEMO_STAFF } from './config';
import { DEMO_PASSWORD, findStaffByCredentials } from './credentials';

describe('findStaffByCredentials', () => {
  it('matches every staff member by employee ID and by email', () => {
    for (const s of DEMO_STAFF) {
      expect(findStaffByCredentials(s.employeeId, DEMO_PASSWORD)).toBe(s);
      expect(findStaffByCredentials(s.email, DEMO_PASSWORD)).toBe(s);
    }
  });

  it('ignores case and surrounding whitespace in the identifier', () => {
    expect(findStaffByCredentials('  wb-1002 ', DEMO_PASSWORD)?.name).toBe('Rina Aquino');
    expect(findStaffByCredentials('RINA.AQUINO@WHITEBANK.EXAMPLE', DEMO_PASSWORD)?.name).toBe('Rina Aquino');
  });

  it('rejects a wrong or empty password and an unknown or empty identifier', () => {
    expect(findStaffByCredentials('WB-1001', 'nope')).toBeUndefined();
    expect(findStaffByCredentials('WB-1001', '')).toBeUndefined();
    expect(findStaffByCredentials('WB-9999', DEMO_PASSWORD)).toBeUndefined();
    expect(findStaffByCredentials('   ', DEMO_PASSWORD)).toBeUndefined();
  });

  it('has unique employee IDs and emails', () => {
    expect(new Set(DEMO_STAFF.map((s) => s.employeeId)).size).toBe(DEMO_STAFF.length);
    expect(new Set(DEMO_STAFF.map((s) => s.email)).size).toBe(DEMO_STAFF.length);
  });
});

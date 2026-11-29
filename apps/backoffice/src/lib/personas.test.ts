import { describe, expect, it } from 'vitest';
import { DEMO_STAFF } from './config';
import { personaView } from './personas';

describe('personaView', () => {
  it.each(DEMO_STAFF.map((s) => [s.name, s] as const))('%s has initials, role label and blurb', (_n, staff) => {
    const v = personaView(staff);
    expect(v.initials).toMatch(/^[A-Z]{1,2}$/);
    expect(v.roleLabel.length).toBeGreaterThan(0);
    expect(v.blurb.length).toBeGreaterThan(0);
  });

  it('shows the approver limit and grades', () => {
    const approver = DEMO_STAFF.find((s) => s.role === 'APPROVER')!;
    const v = personaView(approver);
    expect(v.limitLabel).toContain('₱1,000,000');
    expect(v.limitLabel).toContain('A–C');
  });

  it('has no limit label for the other roles', () => {
    for (const s of DEMO_STAFF.filter((x) => x.role !== 'APPROVER')) {
      expect(personaView(s).limitLabel).toBeUndefined();
    }
  });
});

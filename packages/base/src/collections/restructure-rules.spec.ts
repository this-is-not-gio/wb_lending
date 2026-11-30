import { canTransition, RESTRUCTURE_MAX_TENOR, restructureSchedule, validTenor } from './restructure-rules';

describe('restructureSchedule', () => {
  it('puts the remainder on the last installment: ₱10,000.01 over 3 months', () => {
    const s = restructureSchedule(1_000_001, 3, false, '2026-11-30');
    expect(s.map((i) => i.totalCentavos)).toEqual([333_333, 333_333, 333_335]);
    expect(s.reduce((sum, i) => sum + i.totalCentavos, 0)).toBe(1_000_001);
  });

  it('adds no interest: principal equals total on every installment', () => {
    for (const i of restructureSchedule(1_234_567, 7, false, '2026-11-30')) {
      expect(i.interestCentavos).toBe(0);
      expect(i.principalCentavos).toBe(i.totalCentavos);
    }
  });

  it('totals the outstanding exactly for every tenor from 1 to 36', () => {
    for (let t = 1; t <= RESTRUCTURE_MAX_TENOR; t++) {
      const s = restructureSchedule(9_876_543, t, t % 2 === 0, '2026-11-30');
      expect(s).toHaveLength(t);
      expect(s.reduce((sum, i) => sum + i.totalCentavos, 0)).toBe(9_876_543);
      expect(s.map((i) => i.number)).toEqual(Array.from({ length: t }, (_, k) => k + 1));
    }
  });

  it('starts one month out without the holiday and two with it', () => {
    expect(restructureSchedule(1_200_000, 12, false, '2026-11-30')[0].dueDate).toBe('2026-12-30');
    expect(restructureSchedule(1_200_000, 12, true, '2026-11-30')[0].dueDate).toBe('2027-01-30');
  });

  it('uses addMonths for month-end dates (clamped, anchored on the first due date)', () => {
    const s = restructureSchedule(300_000, 3, false, '2026-12-31'); // first due 2027-01-31
    expect(s.map((i) => i.dueDate)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });

  it('refuses a tenor outside 1-36 or a non-positive outstanding', () => {
    expect(() => restructureSchedule(1_000, 0, false, '2026-11-30')).toThrow();
    expect(() => restructureSchedule(1_000, 37, false, '2026-11-30')).toThrow();
    expect(() => restructureSchedule(0, 12, false, '2026-11-30')).toThrow();
  });
});

describe('validTenor', () => {
  it('accepts integers 1 to 36 only', () => {
    expect([1, 12, 36].every(validTenor)).toBe(true);
    expect([0, 37, 6.5, -1, NaN, '12', null, undefined].some(validTenor)).toBe(false);
  });
});

describe('canTransition', () => {
  it('allows the workflow edges', () => {
    expect(canTransition('REQUESTED', 'PROPOSED')).toBe(true);
    expect(canTransition('PROPOSED', 'APPROVED')).toBe(true);
    expect(canTransition('APPROVED', 'BOOKED')).toBe(true);
    expect(canTransition('REQUESTED', 'REJECTED')).toBe(true);
    expect(canTransition('PROPOSED', 'REJECTED')).toBe(true);
  });

  it('rejects every other transition', () => {
    expect(canTransition('REQUESTED', 'APPROVED')).toBe(false);
    expect(canTransition('REQUESTED', 'BOOKED')).toBe(false);
    expect(canTransition('PROPOSED', 'PROPOSED')).toBe(false);
    expect(canTransition('PROPOSED', 'BOOKED')).toBe(false);
    expect(canTransition('APPROVED', 'REJECTED')).toBe(false);
    expect(canTransition('APPROVED', 'PROPOSED')).toBe(false);
    expect(canTransition('BOOKED', 'APPROVED')).toBe(false);
    expect(canTransition('BOOKED', 'REJECTED')).toBe(false);
    expect(canTransition('REJECTED', 'PROPOSED')).toBe(false);
  });
});

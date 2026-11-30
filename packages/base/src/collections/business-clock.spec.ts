import { BusinessClock, InvalidClockValueError, manilaDate } from './business-clock';

describe('BusinessClock', () => {
  it('rolls the Manila date over at 16:00 UTC', () => {
    expect(manilaDate(new Date('2026-11-29T15:59:00Z'))).toBe('2026-11-29');
    expect(manilaDate(new Date('2026-11-29T16:30:00Z'))).toBe('2026-11-30');
  });
  it('sets and clears an override', () => {
    const c = new BusinessClock();
    c.set('2026-12-09T02:00:00Z');
    expect(c.state()).toEqual({ now: '2026-12-09T02:00:00.000Z', businessDate: '2026-12-09', overridden: true });
    c.set(null);
    expect(c.state().overridden).toBe(false);
  });
  it('rejects an invalid value and keeps the clock unchanged', () => {
    const c = new BusinessClock();
    c.set('2026-12-09T02:00:00Z');
    expect(() => c.set('not-a-date')).toThrow(InvalidClockValueError);
    expect(c.businessDate()).toBe('2026-12-09');
  });
});

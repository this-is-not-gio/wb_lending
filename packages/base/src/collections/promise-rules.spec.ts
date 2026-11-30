import { PROMISE_MAX_DAYS, promiseRules, promiseStatus } from './promise-rules';

const TODAY = '2026-11-29';
const plus = (n: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

describe('promiseStatus', () => {
  const base = { amount: 500000, payBy: TODAY, overdueAtPromise: 1000000, overdueNow: 1000000, businessDate: TODAY };

  it('is OPEN on the pay-by date', () => {
    expect(promiseStatus(base)).toBe('OPEN');
  });
  it('is BROKEN the day after payBy', () => {
    expect(promiseStatus({ ...base, businessDate: plus(1) })).toBe('BROKEN');
  });
  it('is KEPT when the overdue amount dropped by at least the amount, even after payBy', () => {
    expect(promiseStatus({ ...base, overdueNow: 500000 })).toBe('KEPT');
    expect(promiseStatus({ ...base, overdueNow: 0, businessDate: plus(5) })).toBe('KEPT');
  });
  it('is not KEPT when the drop is smaller than the amount', () => {
    expect(promiseStatus({ ...base, overdueNow: 500001 })).toBe('OPEN');
    expect(promiseStatus({ ...base, overdueNow: 500001, businessDate: plus(1) })).toBe('BROKEN');
  });
});

describe('promiseRules', () => {
  const ok = { dpd: 34, overdue: 2200000, amount: 2200000, payBy: plus(7), businessDate: TODAY, latestStatus: null };

  it('accepts a valid promise', () => {
    expect(promiseRules(ok)).toBeNull();
  });
  it('refuses amount 0 and overdue + 1, accepts exactly overdue', () => {
    expect(promiseRules({ ...ok, amount: 0 })).toBe('PROMISE_AMOUNT');
    expect(promiseRules({ ...ok, amount: ok.overdue + 1 })).toBe('PROMISE_AMOUNT');
    expect(promiseRules({ ...ok, amount: ok.overdue })).toBeNull();
  });
  it('refuses dates -1 and +15, accepts 0 and +14', () => {
    expect(PROMISE_MAX_DAYS).toBe(14);
    expect(promiseRules({ ...ok, payBy: plus(-1) })).toBe('PROMISE_DATE');
    expect(promiseRules({ ...ok, payBy: plus(15) })).toBe('PROMISE_DATE');
    expect(promiseRules({ ...ok, payBy: plus(0) })).toBeNull();
    expect(promiseRules({ ...ok, payBy: plus(14) })).toBeNull();
  });
  it('refuses when the latest promise is OPEN, allows after BROKEN or KEPT', () => {
    expect(promiseRules({ ...ok, latestStatus: 'OPEN' })).toBe('PROMISE_OPEN');
    expect(promiseRules({ ...ok, latestStatus: 'BROKEN' })).toBeNull();
    expect(promiseRules({ ...ok, latestStatus: 'KEPT' })).toBeNull();
  });
  it('reports DPD 0 first, then open, then amount, then date', () => {
    const bad = { ...ok, amount: 0, payBy: plus(99), latestStatus: 'OPEN' as const };
    expect(promiseRules({ ...bad, dpd: 0 })).toBe('NOT_DELINQUENT');
    expect(promiseRules(bad)).toBe('PROMISE_OPEN');
    expect(promiseRules({ ...bad, latestStatus: null })).toBe('PROMISE_AMOUNT');
    expect(promiseRules({ ...bad, latestStatus: null, amount: 1 })).toBe('PROMISE_DATE');
  });
});

import { describe, expect, it } from 'vitest';
import { IdempotencyKeys, isTransportFailure, scheduleRows, scheduleTotal } from './booking';

describe('schedule formatting', () => {
  const schedule = [
    { number: 1, dueDate: '2026-12-28', principalCentavos: 625000, interestCentavos: 180000, totalCentavos: 805000 },
    { number: 2, dueDate: '2027-01-28', principalCentavos: 625001, interestCentavos: 180000, totalCentavos: 805001 },
  ];

  it('formats centavos as pesos', () => {
    expect(scheduleRows(schedule)[0]).toEqual({
      number: 1, dueDate: '2026-12-28', principal: '₱6,250.00', interest: '₱1,800.00', total: '₱8,050.00',
    });
    expect(scheduleRows(schedule)[1].total).toBe('₱8,050.01');
  });

  it('sums installments in integer centavos', () => {
    expect(scheduleTotal(schedule)).toBe(1610001);
  });
});

describe('idempotency keys', () => {
  const counter = () => {
    let n = 0;
    return () => `k${++n}`;
  };

  it('reuses the key when the same action is resubmitted', () => {
    const keys = new IdempotencyKeys(counter());
    expect(keys.keyFor('confirm')).toBe('k1');
    expect(keys.keyFor('confirm')).toBe('k1');
  });

  it('takes a new key after the action settles', () => {
    const keys = new IdempotencyKeys(counter());
    keys.keyFor('confirm');
    keys.settle('confirm');
    expect(keys.keyFor('confirm')).toBe('k2');
  });

  it('keeps actions apart', () => {
    const keys = new IdempotencyKeys(counter());
    expect(keys.keyFor('confirm')).toBe('k1');
    expect(keys.keyFor('reject')).toBe('k2');
  });

  it('retry always sends a new key', () => {
    const keys = new IdempotencyKeys(counter());
    const first = keys.keyFor('confirm');
    expect(keys.renew('confirm')).not.toBe(first);
  });

  it('detects a transport failure', () => {
    expect(isTransportFailure({ status: 503, title: 'API unavailable' })).toBe(true);
    expect(isTransportFailure({ status: 503, title: 'Service unavailable', type: '/problems/service-unavailable' })).toBe(false);
  });
});

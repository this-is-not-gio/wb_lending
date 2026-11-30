import { bucket, dpd, outstandingPrincipalCentavos, overdueCentavos, ScheduledInstallment } from './dpd';
import { nextAction, STRATEGY } from './strategy';

const TODAY = '2026-11-29';
const daysAgo = (n: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
const inst = (dueDate: string, totalCentavos = 500000, paidCentavos = 0, principalCentavos = 400000): ScheduledInstallment =>
  ({ dueDate, totalCentavos, paidCentavos, principalCentavos });

describe('dpd', () => {
  it('is 0 when nothing is due yet', () => {
    expect(dpd([inst(daysAgo(-5))], TODAY)).toBe(0);
  });
  it('uses the oldest unpaid installment', () => {
    expect(dpd([inst(daysAgo(34)), inst(daysAgo(4))], TODAY)).toBe(34);
  });
  it('treats a partly paid installment as unpaid', () => {
    expect(dpd([inst(daysAgo(10), 500000, 499999)], TODAY)).toBe(10);
  });
  it('skips fully paid installments', () => {
    expect(dpd([inst(daysAgo(35), 500000, 500000), inst(daysAgo(5))], TODAY)).toBe(5);
  });
  it('does not count an installment due today as late', () => {
    expect(dpd([inst(TODAY)], TODAY)).toBe(0);
  });
});

describe('bucket', () => {
  it.each([
    [1, '1-30'], [30, '1-30'], [31, '31-60'], [60, '31-60'], [61, '61-90'], [90, '61-90'], [91, '90+'],
  ])('DPD %i is in %s', (d, b) => expect(bucket(d)).toBe(b));
  it('has no bucket at DPD 0', () => expect(bucket(0)).toBeNull());
});

describe('amounts', () => {
  it('overdue counts only installments already due', () => {
    expect(overdueCentavos([inst(daysAgo(34)), inst(daysAgo(4)), inst(daysAgo(-26))], TODAY)).toBe(1000000);
  });
  it('partial payment reduces overdue', () => {
    expect(overdueCentavos([inst(daysAgo(10), 500000, 100000)], TODAY)).toBe(400000);
  });
  it('outstanding principal leaves out fully paid installments', () => {
    const s = [inst(daysAgo(40), 500000, 500000), inst(daysAgo(10), 500000, 100000), inst(daysAgo(-20))];
    expect(outstandingPrincipalCentavos(s)).toBe(800000);
  });
});

describe('strategy', () => {
  it('maps 34 DPD to "Call and request promise to pay"', () => {
    expect(nextAction(bucket(34)!)).toBe('Call and request promise to pay');
  });
  it('maps every bucket and is frozen', () => {
    expect(Object.keys(STRATEGY).sort()).toEqual(['1-30', '31-60', '61-90', '90+']);
    expect(Object.isFrozen(STRATEGY)).toBe(true);
  });
});

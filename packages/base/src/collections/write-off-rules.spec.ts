import { canRecommend, canWriteOffTransition, recoveryAllowed, remaining, WRITE_OFF_MIN_DPD } from './write-off-rules';

describe('write-off rules', () => {
  it('eligibility starts at 120 DPD', () => {
    expect(WRITE_OFF_MIN_DPD).toBe(120);
    expect(canRecommend(119)).toBe(false);
    expect(canRecommend(120)).toBe(true);
    expect(canRecommend(128)).toBe(true);
    expect(canRecommend(0)).toBe(false);
  });

  it('allows only RECOMMENDED -> WRITTEN_OFF and RECOMMENDED -> REJECTED', () => {
    expect(canWriteOffTransition('RECOMMENDED', 'WRITTEN_OFF')).toBe(true);
    expect(canWriteOffTransition('RECOMMENDED', 'REJECTED')).toBe(true);
    expect(canWriteOffTransition('WRITTEN_OFF', 'REJECTED')).toBe(false);
    expect(canWriteOffTransition('WRITTEN_OFF', 'WRITTEN_OFF')).toBe(false);
    expect(canWriteOffTransition('REJECTED', 'WRITTEN_OFF')).toBe(false);
    expect(canWriteOffTransition('REJECTED', 'RECOMMENDED')).toBe(false);
  });

  it('remaining subtracts recoveries', () => {
    expect(remaining(100_000, [])).toBe(100_000);
    expect(remaining(100_000, [15_000, 5_000])).toBe(80_000);
    expect(remaining(100_000, [100_000])).toBe(0);
  });

  it('a recovery equal to the remaining amount is allowed; 1 centavo more is not', () => {
    expect(recoveryAllowed(100_000, [99_000], 1_000)).toBe(true);
    expect(recoveryAllowed(100_000, [99_000], 1_001)).toBe(false);
    expect(recoveryAllowed(100_000, [], 0)).toBe(false);
    expect(recoveryAllowed(100_000, [], 15.5)).toBe(false);
  });
});

import { BureauUnavailableError } from '@wb-lending/contracts';
import { BureauSimulator, bureauTimeoutMs, fetchBureauResult } from './bureau.simulator';

const files: Record<string, 'FULL' | 'THIN' | 'NONE'> = { joel: 'THIN', maria: 'FULL' };
const lookup = async (id: string) => files[id] ?? 'NONE';

describe('BureauSimulator', () => {
  it('Seeded file returned in NORMAL mode', async () => {
    const sim = new BureauSimulator(lookup, 300, 'NORMAL');
    expect(await sim.getFile('joel')).toEqual({ fileType: 'THIN' });
    expect(await fetchBureauResult(sim, 'maria', 300)).toEqual({ status: 'OK', fileType: 'FULL' });
  });

  it('Outage fails at once and is reported unavailable', async () => {
    const sim = new BureauSimulator(lookup, 300, 'OUTAGE');
    await expect(sim.getFile('maria')).rejects.toBeInstanceOf(BureauUnavailableError);
    const started = Date.now();
    expect(await fetchBureauResult(sim, 'maria', 300)).toEqual({ status: 'UNAVAILABLE', kind: 'OUTAGE' });
    expect(Date.now() - started).toBeLessThan(100);
  });

  it('Timeout is bounded: unavailable between 300 and 800 ms', async () => {
    const sim = new BureauSimulator(lookup, 300, 'TIMEOUT');
    const started = Date.now();
    expect(await fetchBureauResult(sim, 'maria', 300)).toEqual({ status: 'UNAVAILABLE', kind: 'TIMEOUT' });
    const elapsed = Date.now() - started;
    expect(elapsed).toBeGreaterThanOrEqual(300);
    expect(elapsed).toBeLessThanOrEqual(800);
  });

  it('Mode can be changed at runtime', async () => {
    const sim = new BureauSimulator(lookup, 300, 'NORMAL');
    sim.setMode('OUTAGE');
    expect(sim.getMode()).toBe('OUTAGE');
    expect(await fetchBureauResult(sim, 'maria', 300)).toEqual({ status: 'UNAVAILABLE', kind: 'OUTAGE' });
  });

  it('Non-availability errors are not swallowed', async () => {
    const broken = { getFile: async () => { throw new Error('boom'); } };
    await expect(fetchBureauResult(broken, 'x', 300)).rejects.toThrow('boom');
  });

  it('BUREAU_TIMEOUT_MS defaults to 2000 and honours the env', () => {
    expect(bureauTimeoutMs({})).toBe(2000);
    expect(bureauTimeoutMs({ BUREAU_TIMEOUT_MS: '300' })).toBe(300);
    expect(bureauTimeoutMs({ BUREAU_TIMEOUT_MS: 'abc' })).toBe(2000);
  });
});

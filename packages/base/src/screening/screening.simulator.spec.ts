import { ServiceUnavailableError } from '@wb-lending/contracts';
import { fetchScreeningResult, ScreeningSimulator, screeningTimeoutMs } from './screening.simulator';

const flags: Record<string, boolean> = { carlos: true, maria: false };
const lookup = async (id: string) => flags[id] ?? false;

describe('ScreeningSimulator', () => {
  it('Match returned', async () => {
    const sim = new ScreeningSimulator(lookup, 300, 'NORMAL');
    expect(await sim.screen('carlos')).toEqual({ match: true });
    expect(await fetchScreeningResult(sim, 'carlos', 300)).toEqual({ status: 'OK', match: true });
  });

  it('No match returned', async () => {
    const sim = new ScreeningSimulator(lookup, 300, 'NORMAL');
    expect(await fetchScreeningResult(sim, 'maria', 300)).toEqual({ status: 'OK', match: false });
  });

  it('Outage fails at once as unavailable', async () => {
    const sim = new ScreeningSimulator(lookup, 300, 'OUTAGE');
    await expect(sim.screen('maria')).rejects.toBeInstanceOf(ServiceUnavailableError);
    const started = Date.now();
    expect(await fetchScreeningResult(sim, 'maria', 300)).toEqual({ status: 'UNAVAILABLE', kind: 'OUTAGE' });
    expect(Date.now() - started).toBeLessThan(100);
  });

  it('Timeout bounded: unavailable between 300 and 800 ms', async () => {
    const sim = new ScreeningSimulator(lookup, 300, 'TIMEOUT');
    const started = Date.now();
    expect(await fetchScreeningResult(sim, 'maria', 300)).toEqual({ status: 'UNAVAILABLE', kind: 'TIMEOUT' });
    const elapsed = Date.now() - started;
    expect(elapsed).toBeGreaterThanOrEqual(295);
    expect(elapsed).toBeLessThanOrEqual(800);
  });

  it('Default mode is NORMAL without AML_SCREENING_MODE; env honoured', () => {
    const saved = process.env.AML_SCREENING_MODE;
    delete process.env.AML_SCREENING_MODE;
    expect(new ScreeningSimulator(lookup).getMode()).toBe('NORMAL');
    process.env.AML_SCREENING_MODE = 'OUTAGE';
    expect(new ScreeningSimulator(lookup).getMode()).toBe('OUTAGE');
    process.env.AML_SCREENING_MODE = 'BROKEN';
    expect(new ScreeningSimulator(lookup).getMode()).toBe('NORMAL');
    if (saved === undefined) delete process.env.AML_SCREENING_MODE;
    else process.env.AML_SCREENING_MODE = saved;
  });

  it('Mode can be changed at runtime', async () => {
    const sim = new ScreeningSimulator(lookup, 300, 'NORMAL');
    sim.setMode('OUTAGE');
    expect(await fetchScreeningResult(sim, 'maria', 300)).toEqual({ status: 'UNAVAILABLE', kind: 'OUTAGE' });
  });

  it('Unexpected errors are rethrown', async () => {
    const broken = { screen: async () => { throw new Error('boom'); } };
    await expect(fetchScreeningResult(broken, 'x', 300)).rejects.toThrow('boom');
  });

  it('SCREENING_TIMEOUT_MS defaults to 3000 and honours the env', () => {
    expect(screeningTimeoutMs({})).toBe(3000);
    expect(screeningTimeoutMs({ SCREENING_TIMEOUT_MS: '300' })).toBe(300);
    expect(screeningTimeoutMs({ SCREENING_TIMEOUT_MS: 'x' })).toBe(3000);
  });
});

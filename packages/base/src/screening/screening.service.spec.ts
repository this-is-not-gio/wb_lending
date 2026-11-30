import { AmlScreening, ServiceUnavailableError } from '@wb-lending/contracts';
import { CallRecorder, outcomeOf } from '../admin/call-recorder';
import { CircuitBreaker } from './circuit-breaker';
import { ScreeningService } from './screening.service';

/** Recorder stub: keeps the outcomes instead of writing rows. */
function recorder() {
  const outcomes: string[] = [];
  const rec = {
    async record<T>(_meta: unknown, fn: () => Promise<T>): Promise<T> {
      const r = await fn();
      outcomes.push(outcomeOf(r));
      return r;
    },
  } as unknown as CallRecorder;
  return { rec, outcomes };
}

/** A port that fails `failures` times, then answers no match. Counts calls. */
function flaky(failures: number) {
  let calls = 0;
  const port: AmlScreening = {
    async screen() {
      calls++;
      if (calls <= failures) throw new ServiceUnavailableError('down');
      return { match: false };
    },
  };
  return { port, calls: () => calls };
}

describe('ScreeningService', () => {
  const saved = process.env.SCREENING_RETRIES;
  afterEach(() => {
    if (saved === undefined) delete process.env.SCREENING_RETRIES;
    else process.env.SCREENING_RETRIES = saved;
  });

  it('Recovers on retry', async () => {
    const { rec, outcomes } = recorder();
    const p = flaky(1);
    const svc = new ScreeningService(p.port, new CircuitBreaker(), rec);
    expect(await svc.screen('a', null)).toEqual({ status: 'OK', match: false });
    expect(outcomes).toEqual(['OUTAGE', 'OK']);
  });

  it('Gives up after the configured retries', async () => {
    process.env.SCREENING_RETRIES = '2';
    const { rec, outcomes } = recorder();
    const p = flaky(99);
    const svc = new ScreeningService(p.port, new CircuitBreaker(), rec);
    expect(await svc.screen('a', null)).toEqual({ status: 'UNAVAILABLE', kind: 'OUTAGE' });
    expect(p.calls()).toBe(3);
    expect(outcomes).toEqual(['OUTAGE', 'OUTAGE', 'OUTAGE']);
  });

  it('Circuit opens after 5 failures in a row and skips the simulator', async () => {
    process.env.SCREENING_RETRIES = '0';
    let now = 0;
    const breaker = new CircuitBreaker(5, 60_000, () => now);
    const { rec, outcomes } = recorder();
    const p = flaky(99);
    const svc = new ScreeningService(p.port, breaker, rec);
    for (let i = 0; i < 5; i++) await svc.screen('a', null);
    expect(p.calls()).toBe(5);
    expect(await svc.screen('a', null)).toEqual({ status: 'UNAVAILABLE', kind: 'OUTAGE' });
    expect(p.calls()).toBe(5);
    expect(outcomes).toHaveLength(6);
    now = 60_000;
    await svc.screen('a', null);
    expect(p.calls()).toBe(6);
  });

  it('Restore resets the circuit', async () => {
    process.env.SCREENING_RETRIES = '0';
    const breaker = new CircuitBreaker(5, 60_000, () => 0);
    const { rec } = recorder();
    const p = flaky(5);
    const svc = new ScreeningService(p.port, breaker, rec);
    for (let i = 0; i < 5; i++) await svc.screen('a', null);
    expect(breaker.isOpen()).toBe(true);
    svc.resetBreaker();
    expect(await svc.screen('a', null)).toEqual({ status: 'OK', match: false });
    expect(p.calls()).toBe(6);
  });

  it('A success closes the count', () => {
    const b = new CircuitBreaker(2, 1000, () => 0);
    b.failure();
    b.success();
    b.failure();
    expect(b.isOpen()).toBe(false);
  });
});

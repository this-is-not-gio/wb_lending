import { BureauUnavailableError, ServiceUnavailableError } from '@wb-lending/contracts';
import { CallRecorder, outcomeOf } from './call-recorder';

function recorderWith(insert: jest.Mock) {
  const ds = { getRepository: () => ({ insert }) } as never;
  return new CallRecorder(ds);
}
const meta = { service: 'credit-bureau', operation: 'get-file', applicationId: 'app-1' };

describe('CallRecorder', () => {
  it('OK result is recorded and returned unchanged', async () => {
    const insert = jest.fn().mockResolvedValue(undefined);
    const result = { status: 'OK', fileType: 'FULL' };
    expect(await recorderWith(insert).record(meta, async () => result)).toBe(result);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ service: 'credit-bureau', operation: 'get-file', applicationId: 'app-1', outcome: 'OK' }));
  });

  it('a returned UNAVAILABLE is mapped by its kind', () => {
    expect(outcomeOf({ status: 'UNAVAILABLE', kind: 'TIMEOUT' })).toBe('TIMEOUT');
    expect(outcomeOf({ status: 'UNAVAILABLE', kind: 'OUTAGE' })).toBe('OUTAGE');
    expect(outcomeOf({ status: 'UNAVAILABLE' })).toBe('OUTAGE');
  });

  it('thrown errors map to OUTAGE, TIMEOUT or ERROR and are rethrown as is', async () => {
    const insert = jest.fn().mockResolvedValue(undefined);
    const r = recorderWith(insert);
    const outage = new ServiceUnavailableError('x');
    const timeout = new BureauUnavailableError('x', 'TIMEOUT');
    const other = new Error('boom');
    await expect(r.record(meta, async () => { throw outage; })).rejects.toBe(outage);
    await expect(r.record(meta, async () => { throw timeout; })).rejects.toBe(timeout);
    await expect(r.record(meta, async () => { throw other; })).rejects.toBe(other);
    expect(insert.mock.calls.map((c) => c[0].outcome)).toEqual(['OUTAGE', 'TIMEOUT', 'ERROR']);
  });

  it('a failed insert is swallowed and the result is unchanged', async () => {
    const insert = jest.fn().mockRejectedValue(new Error('db down'));
    const r = recorderWith(insert);
    expect(await r.record(meta, async () => 42)).toBe(42);
    const err = new Error('boom');
    await expect(r.record(meta, async () => { throw err; })).rejects.toBe(err);
  });

  it('stores no payload columns', async () => {
    const insert = jest.fn().mockResolvedValue(undefined);
    await recorderWith(insert).record(meta, async () => ({ secret: 'x' }));
    expect(Object.keys(insert.mock.calls[0][0]).sort()).toEqual(['applicationId', 'latencyMs', 'operation', 'outcome', 'service']);
  });
});

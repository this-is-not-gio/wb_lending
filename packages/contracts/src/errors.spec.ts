import { BureauUnavailableError, ServiceUnavailableError } from './index';

describe('unavailable errors carry a failure kind', () => {
  it('defaults to OUTAGE', () => {
    expect(new BureauUnavailableError().kind).toBe('OUTAGE');
    expect(new ServiceUnavailableError('x').kind).toBe('OUTAGE');
  });

  it('keeps TIMEOUT when given', () => {
    expect(new BureauUnavailableError('slow', 'TIMEOUT').kind).toBe('TIMEOUT');
    expect(new ServiceUnavailableError('slow', 'TIMEOUT').kind).toBe('TIMEOUT');
  });
});

import { ArgumentsHost } from '@nestjs/common';
import { DomainErrorFilter } from './domain-error.filter';
import { MakerCheckerError } from './authority/authority';

function run(error: MakerCheckerError | RangeError) {
  const sent: { status?: number; body?: Record<string, unknown> } = {};
  const res = {
    status(s: number) {
      sent.status = s;
      return res;
    },
    type() {
      return res;
    },
    send(b: Record<string, unknown>) {
      sent.body = b;
    },
  };
  const host = { switchToHttp: () => ({ getRequest: () => ({ url: '/x' }), getResponse: () => res }) } as unknown as ArgumentsHost;
  new DomainErrorFilter().catch(error, host);
  return sent;
}

describe('DomainErrorFilter', () => {
  it('maps MakerCheckerError to 403 /problems/maker-checker', () => {
    const { status, body } = run(new MakerCheckerError('same person'));
    expect(status).toBe(403);
    expect(body).toMatchObject({ type: '/problems/maker-checker', status: 403, detail: 'same person', instance: '/x' });
  });

  it('maps RangeError to 422', () => {
    const { status, body } = run(new RangeError('tenor out of range'));
    expect(status).toBe(422);
    expect(body).toMatchObject({ status: 422, detail: 'tenor out of range' });
  });
});

import { ArgumentsHost } from '@nestjs/common';
import { FILTER_CATCH_EXCEPTIONS } from '@nestjs/common/constants';
import { InputRangeError, MoneyError } from '@wb-lending/core';
import { DomainErrorFilter } from './domain-error.filter';
import { MakerCheckerError } from './authority/authority';

function run(error: Error) {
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
  new DomainErrorFilter().catch(error as MakerCheckerError, host);
  return sent;
}

describe('DomainErrorFilter', () => {
  it('maps MakerCheckerError to 403 /problems/maker-checker', () => {
    const { status, body } = run(new MakerCheckerError('same person'));
    expect(status).toBe(403);
    expect(body).toMatchObject({ type: '/problems/maker-checker', status: 403, detail: 'same person', instance: '/x' });
  });

  it.each([new InputRangeError('invalid date: x'), new MoneyError('principal must be positive')])('maps %s to 422', (e) => {
    const { status, body } = run(e);
    expect(status).toBe(422);
    expect(body).toMatchObject({ status: 422, detail: e.message });
  });

  it('does not claim a bare RangeError (a bug stays a 500)', () => {
    const catches = Reflect.getMetadata(FILTER_CATCH_EXCEPTIONS, DomainErrorFilter) as unknown[];
    expect(catches).not.toContain(RangeError);
  });
});

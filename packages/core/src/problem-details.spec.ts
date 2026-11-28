import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ProblemException, toProblem, UnprocessableProblem } from './problem-details';

describe('toProblem', () => {
  it('400 lists validation errors', () => {
    const p = toProblem(new BadRequestException(['amount must be an integer']), '/applications');
    expect(p).toMatchObject({
      status: 400,
      title: 'Bad Request',
      errors: ['amount must be an integer'],
      instance: '/applications',
    });
  });

  it.each([
    [new UnauthorizedException('Sign in required.'), 401],
    [new ForbiddenException('No.'), 403],
    [new NotFoundException('Missing.'), 404],
    [new UnprocessableProblem('Amount outside product limits.'), 422],
  ])('maps %s to %i with a readable detail', (ex, status) => {
    const p = toProblem(ex);
    expect(p.status).toBe(status);
    expect(p.title).toBeTruthy();
    expect(p.detail).toBeTruthy();
  });

  it('500 hides internals and has no stack', () => {
    const p = toProblem(new Error('db password leaked'));
    expect(p).toEqual({
      type: 'https://httpstatuses.io/500',
      title: 'Internal Server Error',
      status: 500,
      detail: 'An unexpected error occurred.',
      instance: undefined,
    });
    expect(JSON.stringify(p)).not.toContain('stack');
  });
});

describe('ProblemException', () => {
  it('carries its own type, reason and hint', () => {
    const p = toProblem(
      new ProblemException(403, '/problems/authority-breach', 'Above your approval authority.', {
        reason: 'ABOVE_AUTHORITY',
        hint: 'Route to credit committee.',
      }),
      '/applications/1/approval',
    );
    expect(p).toMatchObject({
      type: '/problems/authority-breach',
      status: 403,
      title: 'Forbidden',
      detail: 'Above your approval authority.',
      reason: 'ABOVE_AUTHORITY',
      hint: 'Route to credit committee.',
    });
  });
});

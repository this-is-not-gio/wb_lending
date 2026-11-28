import { ArgumentsHost, Catch, ExceptionFilter, UnprocessableEntityException } from '@nestjs/common';
import { ProblemException, toProblem } from '@wb-lending/core';
import { MakerCheckerError } from './authority/authority';

/**
 * Maps domain errors to problem-details (ADR-0001 R8): MakerCheckerError -> 403 /problems/maker-checker,
 * engine/pricing RangeError -> 422. Everything else is left to the core filter.
 */
@Catch(MakerCheckerError, RangeError)
export class DomainErrorFilter implements ExceptionFilter {
  catch(exception: MakerCheckerError | RangeError, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<{ url?: string }>();
    const mapped =
      exception instanceof MakerCheckerError
        ? new ProblemException(403, '/problems/maker-checker', exception.message, { title: 'Maker-checker violation' })
        : new UnprocessableEntityException(exception.message);
    const body = toProblem(mapped, req?.url);
    ctx.getResponse().status(body.status).type('application/problem+json').send(body);
  }
}

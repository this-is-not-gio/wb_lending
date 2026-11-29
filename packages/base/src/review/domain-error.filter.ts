import { ArgumentsHost, Catch, ExceptionFilter, UnprocessableEntityException } from '@nestjs/common';
import { InputRangeError, MoneyError, ProblemException, toProblem } from '@wb-lending/core';
import { MakerCheckerError } from './authority/authority';

/**
 * Maps domain errors to problem-details (ADR-0001 R8): MakerCheckerError -> 403 /problems/maker-checker,
 * engine InputRangeError and pricing MoneyError -> 422. A bare RangeError is a bug and stays a 500.
 */
@Catch(MakerCheckerError, InputRangeError, MoneyError)
export class DomainErrorFilter implements ExceptionFilter {
  catch(exception: MakerCheckerError | InputRangeError | MoneyError, host: ArgumentsHost) {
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

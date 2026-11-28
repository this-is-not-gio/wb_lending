import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  errors?: string[];
}

/** Business-rule rejection (422) with optional field-level detail. */
export class UnprocessableProblem extends HttpException {
  constructor(detail: string, errors?: string[]) {
    super({ detail, errors }, HttpStatus.UNPROCESSABLE_ENTITY);
  }
}

const TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  422: 'Unprocessable Content',
  500: 'Internal Server Error',
};

/** Builds an RFC 9457 body from any thrown value. Never includes stack traces (ADR-0001 R8, R9). */
export function toProblem(exception: unknown, instance?: string): ProblemDetails {
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const res = exception.getResponse();
    let detail = exception.message;
    let errors: string[] | undefined;
    if (typeof res === 'object' && res !== null) {
      const r = res as { message?: unknown; detail?: unknown; errors?: unknown };
      if (Array.isArray(r.message)) {
        errors = r.message.map(String);
        detail =
          exception instanceof BadRequestException
            ? 'The request is invalid or incomplete.'
            : errors.join('; ');
      } else if (typeof r.detail === 'string') {
        detail = r.detail;
      } else if (typeof r.message === 'string') {
        detail = r.message;
      }
      if (Array.isArray(r.errors)) errors = r.errors.map(String);
    }
    return {
      type: `https://httpstatuses.io/${status}`,
      title: TITLES[status] ?? 'Error',
      status,
      detail,
      instance,
      ...(errors && errors.length ? { errors } : {}),
    };
  }
  return {
    type: 'https://httpstatuses.io/500',
    title: TITLES[500],
    status: 500,
    detail: 'An unexpected error occurred.',
    instance,
  };
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ProblemDetails');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<{ url?: string; method?: string }>();
    const res = ctx.getResponse();
    const body = toProblem(exception, req?.url);
    if (body.status >= 500) {
      // Route and error type only: no bodies, tokens or personal data (R9).
      this.logger.error(`${req?.method} ${req?.url} -> ${(exception as Error)?.name ?? 'Error'}`);
    }
    res.status(body.status).type('application/problem+json').send(body);
  }
}

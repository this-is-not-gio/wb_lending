import {
  BadRequestException, Body, CallHandler, Controller, ExecutionContext, Get, Injectable, NestInterceptor, PayloadTooLargeException, Post,
  UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { catchError, Observable } from 'rxjs';
import { AuthUser, CurrentUser, Role, Roles, UnprocessableProblem } from '@wb-lending/core';
import { EmailBundleDto } from './intake.dto';
import { IntakeService, MAX_SPREADSHEET_BYTES } from './intake.service';

/** A spreadsheet over the limit is a 422 like any unacceptable file (spec), not the upload library's 413. */
@Injectable()
export class SpreadsheetTooLargeInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((e) => {
        if (e instanceof PayloadTooLargeException) throw new UnprocessableProblem('The file is too large. The limit is 1 MB.');
        throw e;
      }),
    );
  }
}

@ApiTags('intake')
@ApiBearerAuth()
@Controller('intake')
export class IntakeController {
  constructor(private readonly service: IntakeService) {}

  @Post('spreadsheets')
  @Roles(Role.LOAN_OFFICER)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(SpreadsheetTooLargeInterceptor, FileInterceptor('file', { limits: { fileSize: MAX_SPREADSHEET_BYTES, files: 1 } }))
  importSpreadsheet(
    @UploadedFile() file: { originalname: string; mimetype: string; buffer: Buffer } | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    if (!file) throw new BadRequestException('A file is required (multipart field "file").');
    return this.service.importSpreadsheet(file, user);
  }

  @Post('email-bundles')
  @Roles(Role.LOAN_OFFICER)
  createEmailBundle(@Body() dto: EmailBundleDto, @CurrentUser() user: AuthUser) {
    return this.service.createEmailBundle(dto, user);
  }

  @Get('batches')
  @Roles(Role.LOAN_OFFICER)
  listBatches(@CurrentUser() user: AuthUser) {
    return this.service.listBatches(user);
  }
}

import {
  BadRequestException, Body, CallHandler, Controller, ExecutionContext, Get, Injectable, NestInterceptor, NotFoundException,
  Param, ParseUUIDPipe, PayloadTooLargeException, Post, Res, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { catchError, Observable } from 'rxjs';
import { AuthUser, CurrentUser, Role, Roles } from '@wb-lending/core';
import { DocumentType, MAX_DOCUMENT_BYTES } from './document-type';
import { DocumentService } from './document.service';

/** Turns multer's size-limit error into a 413 that names the limit. */
@Injectable()
export class FileTooLargeInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((e) => {
        if (e instanceof PayloadTooLargeException) throw new PayloadTooLargeException('The file is too large. The limit is 10 MB.');
        throw e;
      }),
    );
  }
}

@ApiTags('documents')
@ApiBearerAuth()
@Controller('documents')
export class DocumentController {
  constructor(private readonly service: DocumentService) {}

  @Post()
  @Roles(Role.LOAN_OFFICER)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileTooLargeInterceptor, FileInterceptor('file', { limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1 } }))
  upload(
    @UploadedFile() file: { originalname: string; buffer: Buffer } | undefined,
    @Body() body: { type?: unknown },
    @CurrentUser() user: AuthUser,
  ) {
    if (!file) throw new BadRequestException('A file is required (multipart field "file").');
    const type = body?.type;
    if (typeof type !== 'string' || !Object.values(DocumentType).includes(type as DocumentType)) {
      throw new BadRequestException(`type must be one of: ${Object.values(DocumentType).join(', ')}`);
    }
    return this.service.upload(type as DocumentType, file, user);
  }

  /** Visible to all four staff roles. */
  @Get(':id/content')
  async content(@Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string, @Res() res: Response) {
    const doc = await this.service.content(id);
    if (!doc) throw new NotFoundException(`Document ${id} was not found.`);
    const ascii = doc.fileName.replace(/[^\x20-\x7e]|["\\%]/g, '_');
    res.set({
      'Content-Type': doc.contentType,
      'Content-Length': String(doc.content.length),
      'Content-Disposition': `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(doc.content);
  }
}

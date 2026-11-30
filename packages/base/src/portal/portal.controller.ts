import {
  BadRequestException, Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Put, Req, Res, UnauthorizedException, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiHeader, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { AuthUser, CurrentUser, Public, Role, Roles } from '@wb-lending/core';
import { DataSource } from 'typeorm';
import { Applicant } from '../catalog/applicant.entity';
import { KEY_HEADER, requireKey, Res as HttpRes, send } from '../booking/booking.controller';
import { SetServiceModeDto } from '../booking/booking.dto';
import { DocumentType, MAX_DOCUMENT_BYTES } from '../documents/document-type';
import { FileTooLargeInterceptor } from '../documents/document.controller';
import { DocumentService } from '../documents/document.service';
import { IdempotencyService } from '../booking/idempotency.service';
import { AdminService } from '../admin/admin.service';
import { DeclineOfferDto, InfoResponseDto, PortalCreateApplicationDto, PortalLoginDto, SignAgreementDto } from './portal.dto';
import { OfferService } from './offer.service';
import { PortalService } from './portal.service';

const uuid = new ParseUUIDPipe({ errorHttpStatusCode: 404 });

/** Borrower demo sign-in: pick a seeded applicant, no password (simulated). Public; the list shows only id and name. */
@ApiTags('portal')
@Controller('portal/auth')
export class PortalAuthController {
  constructor(
    private readonly jwt: JwtService,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly portal: PortalService,
  ) {}

  @Public()
  @Get('applicants')
  applicants() {
    return this.portal.applicants();
  }

  @Public()
  @Post('demo-login')
  @HttpCode(200)
  async demoLogin(@Body() dto: PortalLoginDto) {
    const applicant = await this.ds.getRepository(Applicant).findOneBy({ id: dto.applicantId });
    if (!applicant) throw new UnauthorizedException('Unknown demo applicant.');
    const user: AuthUser = { id: applicant.id, name: applicant.fullName, role: Role.BORROWER };
    const accessToken = await this.jwt.signAsync({ sub: user.id, name: user.name, role: user.role });
    return { accessToken, user };
  }
}

/** Every route here names BORROWER, so staff tokens get 403 (RolesGuard). Ownership is checked in the services. */
@ApiTags('portal')
@ApiBearerAuth()
@Roles(Role.BORROWER)
@Controller('portal')
export class PortalController {
  constructor(
    private readonly portal: PortalService,
    private readonly offer: OfferService,
    private readonly documents: DocumentService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Post('documents')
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
    return this.documents.upload(type as DocumentType, file, user);
  }

  @Post('applications')
  create(@Body() dto: PortalCreateApplicationDto, @CurrentUser() user: AuthUser) {
    return this.portal.create(dto, user);
  }

  @Get('applications')
  list(@CurrentUser() user: AuthUser) {
    return this.portal.list(user);
  }

  @Get('applications/:id')
  get(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.portal.get(id, user);
  }

  @Post('applications/:id/info-response')
  @HttpCode(200)
  respond(@Param('id', uuid) id: string, @Body() dto: InfoResponseDto, @CurrentUser() user: AuthUser) {
    return this.portal.respond(id, dto, user);
  }

  @Post('applications/:id/offer/accept')
  @HttpCode(200)
  accept(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.offer.accept(id, user);
  }

  @Post('applications/:id/offer/decline')
  @HttpCode(200)
  decline(@Param('id', uuid) id: string, @Body() dto: DeclineOfferDto, @CurrentUser() user: AuthUser) {
    return this.offer.decline(id, dto.reason, user);
  }

  @Get('applications/:id/agreement')
  agreement(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.offer.agreement(id, user);
  }

  @Post('applications/:id/sign')
  @ApiHeader(KEY_HEADER)
  sign(
    @Param('id', uuid) id: string,
    @Body() dto: SignAgreementDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthUser,
    @Req() req: { originalUrl?: string; url?: string },
    @Res() res: HttpRes,
  ) {
    const k = requireKey(key);
    // A 503 (outage/timeout) is returned but not stored, so the same key can be retried after the switch is restored.
    return this.idempotency
      .run(k, `esign:${id}`, user.id, { acknowledgeDisclosure: dto.acknowledgeDisclosure }, req.originalUrl ?? req.url ?? '', () =>
        this.offer.sign(id, dto.acknowledgeDisclosure, user), [503])
      .then((r) => send(res, r));
  }
}

/** Staff step that releases an approved offer to the borrower (send-offer). Approvers only; the borrower acts next. */
@ApiTags('applications')
@ApiBearerAuth()
@Controller('applications')
export class StaffOfferController {
  constructor(private readonly offer: OfferService) {}

  @Post(':id/offer/send')
  @HttpCode(200)
  @Roles(Role.APPROVER)
  send(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.offer.send(id, user);
  }
}

/** E-sign failure switch, tenant administrator only (audited by AdminService). */
@ApiTags('simulators')
@ApiBearerAuth()
@Roles(Role.TENANT_ADMIN)
@Controller('simulators/e-sign')
export class ESignSimulatorController {
  constructor(private readonly admin: AdminService) {}

  @Get()
  get() {
    return this.admin.getMode('e-sign');
  }

  @Put()
  set(@Body() dto: SetServiceModeDto, @CurrentUser() user: AuthUser) {
    return this.admin.setMode('e-sign', dto.mode, user);
  }
}

import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Role, Roles } from '@wb-lending/core';
import type { ConfigAction } from './config-types';
import { ConfigurationService } from './configuration.service';
import { CreateProductDto, ProductFieldsDto, ReviewNoteDto, RuleSetFieldsDto } from './configuration.dto';

const WRITE = [Role.TENANT_ADMIN, Role.CREDIT_RISK];
/** Compliance reads configuration but cannot change it. Every other role is refused (403). */
const READ = [...WRITE, Role.COMPLIANCE];

const uuid = () => new ParseUUIDPipe({ errorHttpStatusCode: 404 });

/** Product and policy configuration under maker-checker. All rules are enforced here; the UI only mirrors them. */
@ApiTags('configuration')
@ApiBearerAuth()
@Controller('config')
export class ConfigurationController {
  constructor(private readonly config: ConfigurationService) {}

  // ---- products ----
  @Roles(...READ)
  @Get('products')
  products() {
    return this.config.listProducts();
  }

  @Roles(...READ)
  @Get('products/:code')
  product(@Param('code') code: string) {
    return this.config.getProduct(code);
  }

  @Roles(...WRITE)
  @Post('products')
  createProduct(@Body() dto: CreateProductDto, @CurrentUser() user: AuthUser) {
    const { code, ...fields } = dto;
    return this.config.createProduct(code, fields, user);
  }

  @Roles(...WRITE)
  @Post('products/:code/drafts')
  createDraft(@Param('code') code: string, @CurrentUser() user: AuthUser) {
    return this.config.createProductDraft(code, user);
  }

  @Roles(...WRITE)
  @Patch('product-versions/:id')
  editProduct(@Param('id', uuid()) id: string, @Body() dto: ProductFieldsDto, @CurrentUser() user: AuthUser) {
    return this.config.editProductVersion(id, dto, user);
  }

  @Roles(...WRITE)
  @HttpCode(200)
  @Post('product-versions/:id/submit')
  submitProduct(@Param('id', uuid()) id: string, @CurrentUser() user: AuthUser) {
    return this.config.transitionProduct(id, 'submit', null, user);
  }

  @Roles(...WRITE)
  @HttpCode(200)
  @Post('product-versions/:id/approve')
  approveProduct(@Param('id', uuid()) id: string, @CurrentUser() user: AuthUser) {
    return this.config.transitionProduct(id, 'approve', null, user);
  }

  @Roles(...WRITE)
  @HttpCode(200)
  @Post('product-versions/:id/return')
  returnProduct(@Param('id', uuid()) id: string, @Body() dto: ReviewNoteDto, @CurrentUser() user: AuthUser) {
    return this.config.transitionProduct(id, 'return', dto.note?.trim() || null, user);
  }

  @Roles(...WRITE)
  @HttpCode(200)
  @Post('product-versions/:id/discard')
  discardProduct(@Param('id', uuid()) id: string, @CurrentUser() user: AuthUser) {
    return this.config.transitionProduct(id, 'discard', null, user);
  }

  // ---- rule sets ----
  @Roles(...READ)
  @Get('rule-sets')
  ruleSets() {
    return this.config.listRuleSets();
  }

  @Roles(...READ)
  @Get('rule-sets/:version')
  ruleSet(@Param('version', new ParseIntPipe({ errorHttpStatusCode: 404 })) version: number) {
    return this.config.getRuleSet(version);
  }

  @Roles(...WRITE)
  @Post('rule-sets/drafts')
  createRuleSetDraft(@CurrentUser() user: AuthUser) {
    return this.config.createRuleSetDraft(user);
  }

  @Roles(...WRITE)
  @Patch('rule-set-versions/:id')
  editRuleSet(@Param('id', uuid()) id: string, @Body() dto: RuleSetFieldsDto, @CurrentUser() user: AuthUser) {
    return this.config.editRuleSetVersion(id, dto, user);
  }

  private ruleSetAction(id: string, action: ConfigAction, note: string | null, user: AuthUser) {
    return this.config.transitionRuleSet(id, action, note, user);
  }

  @Roles(...WRITE)
  @HttpCode(200)
  @Post('rule-set-versions/:id/submit')
  submitRuleSet(@Param('id', uuid()) id: string, @CurrentUser() user: AuthUser) {
    return this.ruleSetAction(id, 'submit', null, user);
  }

  @Roles(...WRITE)
  @HttpCode(200)
  @Post('rule-set-versions/:id/approve')
  approveRuleSet(@Param('id', uuid()) id: string, @CurrentUser() user: AuthUser) {
    return this.ruleSetAction(id, 'approve', null, user);
  }

  @Roles(...WRITE)
  @HttpCode(200)
  @Post('rule-set-versions/:id/return')
  returnRuleSet(@Param('id', uuid()) id: string, @Body() dto: ReviewNoteDto, @CurrentUser() user: AuthUser) {
    return this.ruleSetAction(id, 'return', dto.note?.trim() || null, user);
  }

  @Roles(...WRITE)
  @HttpCode(200)
  @Post('rule-set-versions/:id/discard')
  discardRuleSet(@Param('id', uuid()) id: string, @CurrentUser() user: AuthUser) {
    return this.ruleSetAction(id, 'discard', null, user);
  }
}

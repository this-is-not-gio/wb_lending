import { ApiPropertyOptional } from '@nestjs/swagger';
import { Allow, IsOptional, IsString, MaxLength } from 'class-validator';
import type { Grade } from '@wb-lending/core';
import type { RequiredDocument } from '../documents/document-type';
import type { ConfigStatus, Referrals } from './config-types';
import type { ProductVersion } from './product-version.entity';
import type { RuleSetVersion } from './rule-set-version.entity';

/**
 * Request bodies. Field types and ranges are checked by the business validators (validateProductDraft /
 * validateRuleSet), so a bad value answers 422 naming the field rather than a generic 400. `@Allow()` only keeps
 * the property past the global whitelist.
 */
export class ProductFieldsDto {
  @ApiPropertyOptional() @Allow() name?: string;
  @ApiPropertyOptional({ description: 'Core-banking product reference' }) @Allow() coreProductRef?: string;
  @ApiPropertyOptional({ description: 'Integer centavos' }) @Allow() minAmountCentavos?: number;
  @ApiPropertyOptional({ description: 'Integer centavos' }) @Allow() maxAmountCentavos?: number;
  @ApiPropertyOptional() @Allow() minTenorMonths?: number;
  @ApiPropertyOptional() @Allow() maxTenorMonths?: number;
  @ApiPropertyOptional({ description: 'Integer centavos' }) @Allow() autoApproveLimitCentavos?: number;
  @ApiPropertyOptional({ description: '[{ type, label }]' }) @Allow() requiredDocuments?: RequiredDocument[];
  @ApiPropertyOptional({ description: 'Decline below this score (450-820)' }) @Allow() declineBelow?: number;
  @ApiPropertyOptional({ description: 'Approve from this score (450-820)' }) @Allow() approveFrom?: number;
  @ApiPropertyOptional({ description: 'A PUBLISHED rule-set version number' }) @Allow() ruleSetVersion?: number;
}

export class CreateProductDto extends ProductFieldsDto {
  @ApiPropertyOptional({ description: '2-10 uppercase letters or digits', example: 'SL' }) @Allow() code?: string;
}

export class RuleSetFieldsDto {
  @ApiPropertyOptional() @Allow() minAge?: number;
  @ApiPropertyOptional() @Allow() maxAge?: number;
  @ApiPropertyOptional({ description: 'Basis points, 1-10000' }) @Allow() dtiCapBasisPoints?: number;
  @ApiPropertyOptional({ description: 'Percent, 1-100' }) @Allow() incomeMismatchPct?: number;
  @ApiPropertyOptional() @Allow() dtiProxyGrade?: Grade;
  @ApiPropertyOptional({ description: '{ dti, mismatch, thin, limit }: true = active. Knockouts cannot be switched off.' })
  @Allow() referrals?: Record<string, unknown>;
}

export class ReviewNoteDto {
  @ApiPropertyOptional({ description: 'Why the change is returned to its author' })
  @IsOptional() @IsString() @MaxLength(500)
  note?: string;
}

export interface ProductVersionDto {
  id: string;
  productCode: string;
  version: number;
  status: ConfigStatus;
  name: string;
  coreProductRef: string;
  minAmountCentavos: number;
  maxAmountCentavos: number;
  minTenorMonths: number;
  maxTenorMonths: number;
  autoApproveLimitCentavos: number;
  requiredDocuments: RequiredDocument[];
  declineBelow: number;
  approveFrom: number;
  ruleSetVersion: number;
  author: { id: string; name: string };
  reviewer: { id: string; name: string } | null;
  reviewNote: string | null;
  submittedAt: Date | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ConfigRowDto {
  code: string;
  name: string;
  published: ProductVersionDto | null;
  draft: ProductVersionDto | null;
}

export interface RuleSetVersionDto {
  id: string;
  version: number;
  status: ConfigStatus;
  minAge: number;
  maxAge: number;
  dtiCapBasisPoints: number;
  incomeMismatchPct: number;
  dtiProxyGrade: Grade;
  referrals: Referrals;
  author: { id: string; name: string };
  reviewer: { id: string; name: string } | null;
  reviewNote: string | null;
  submittedAt: Date | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  /** Product codes whose published version uses this rule set. */
  usedBy: string[];
}

const person = (id: string | null, name: string | null) => (id && name ? { id, name } : null);

export function toProductDto(v: ProductVersion): ProductVersionDto {
  return {
    id: v.id, productCode: v.productCode, version: v.version, status: v.status, name: v.name, coreProductRef: v.coreProductRef,
    minAmountCentavos: v.minAmountCentavos, maxAmountCentavos: v.maxAmountCentavos, minTenorMonths: v.minTenorMonths,
    maxTenorMonths: v.maxTenorMonths, autoApproveLimitCentavos: v.autoApproveLimitCentavos, requiredDocuments: v.requiredDocuments,
    declineBelow: v.declineBelow, approveFrom: v.approveFrom, ruleSetVersion: v.ruleSetVersion,
    author: { id: v.authorId, name: v.authorName }, reviewer: person(v.reviewerId, v.reviewerName), reviewNote: v.reviewNote,
    submittedAt: v.submittedAt, publishedAt: v.publishedAt, createdAt: v.createdAt, updatedAt: v.updatedAt,
  };
}

export function toRuleSetDto(v: RuleSetVersion, usedBy: string[]): RuleSetVersionDto {
  return {
    id: v.id, version: v.version, status: v.status, minAge: v.minAge, maxAge: v.maxAge, dtiCapBasisPoints: v.dtiCapBasisPoints,
    incomeMismatchPct: v.incomeMismatchPct, dtiProxyGrade: v.dtiProxyGrade, referrals: v.referrals,
    author: { id: v.authorId, name: v.authorName }, reviewer: person(v.reviewerId, v.reviewerName), reviewNote: v.reviewNote,
    submittedAt: v.submittedAt, publishedAt: v.publishedAt, createdAt: v.createdAt, updatedAt: v.updatedAt, usedBy,
  };
}

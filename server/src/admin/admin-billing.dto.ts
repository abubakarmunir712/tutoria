import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AiModelKind, PaymentStatus } from '@prisma/client';

export class UpdateBillingSettingsDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  @Max(1_000_000)
  creditsPerUsd?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(100_000)
  usdToGhs?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1_000_000)
  signupBonusCredits?: number;

  @IsOptional()
  @Type(() => Number)
  @IsIn([0, 1])
  creditsEnforced?: number;
}

export class ModelDto {
  @IsOptional() @IsString() @MaxLength(40) provider?: string;
  @IsOptional() @IsString() @MaxLength(120) model?: string;
  @IsOptional() @IsString() @MaxLength(120) label?: string;
  @IsOptional() @IsEnum(AiModelKind) kind?: AiModelKind;
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100_000)
  inputPerM?: number;
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100_000)
  outputPerM?: number;
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100_000)
  cachedPerM?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class PackDto {
  @IsOptional() @IsString() @MaxLength(60) name?: string;
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(10_000)
  usd?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  bonusPercent?: number;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;
}

export class AdjustDto {
  @Type(() => Number)
  @IsNumber()
  @Min(-10_000_000)
  @Max(10_000_000)
  credits!: number;

  @IsOptional() @IsString() @MaxLength(200) note?: string;
}

export class PaymentsQuery {
  @IsOptional() @IsEnum(PaymentStatus) status?: PaymentStatus;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
}

export class ImportCodesDto {
  @IsString() @MaxLength(200_000) text!: string;
  @IsOptional() @IsString() @MaxLength(60) batch?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  maxUses?: number;
  @IsOptional() @IsDateString() expiresAt?: string;
}

export class GenerateCodesDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(2000) count!: number;
  @Type(() => Number) @IsNumber() @Min(0.01) @Max(1_000_000) credits!: number;
  @IsOptional() @IsString() @MaxLength(60) batch?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  maxUses?: number;
  @IsOptional() @IsDateString() expiresAt?: string;
}

export class CodesQuery {
  @IsOptional() @IsString() @MaxLength(60) search?: string;
  @IsOptional() @IsString() @MaxLength(60) batch?: string;
  @IsOptional() @IsIn(['inactive', 'expired']) status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
}

export class CodeActiveDto {
  @IsBoolean() active!: boolean;
}

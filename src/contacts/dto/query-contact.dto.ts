import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { ContactStatus } from '../entities/contact.entity';

export enum SortOrder {
  ASC = 'ASC',
  DESC = 'DESC',
}

const SORT_BY_WHITELIST = [
  'firstName',
  'lastName',
  'email',
  'createdAt',
  'status',
] as const;

export class QueryContactDto {
  @ApiPropertyOptional({
    default: 1,
    minimum: 1,
    description: 'Page number (1-based)',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') {
      return 1;
    }
    return Number(value);
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    default: 10,
    minimum: 1,
    maximum: 100,
    description: 'Items per page',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') {
      return 10;
    }
    return Number(value);
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 10;

  @ApiPropertyOptional({
    description: 'Search by first name, last name, or email (case-insensitive)',
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  search?: string;

  @ApiPropertyOptional({
    enum: ContactStatus,
    description: 'Filter by contact status',
  })
  @IsOptional()
  @IsEnum(ContactStatus)
  status?: ContactStatus;

  @ApiPropertyOptional({
    default: 'createdAt',
    enum: SORT_BY_WHITELIST,
    description: 'Sort column',
  })
  @IsOptional()
  @IsString()
  @IsIn(SORT_BY_WHITELIST)
  @Transform(({ value }) =>
    value === undefined || value === null || value === ''
      ? 'createdAt'
      : value,
  )
  sortBy: string = 'createdAt';

  @ApiPropertyOptional({
    enum: SortOrder,
    default: SortOrder.DESC,
    description: 'Sort direction',
  })
  @IsOptional()
  @IsEnum(SortOrder)
  @Transform(({ value }) =>
    value === undefined || value === null || value === ''
      ? SortOrder.DESC
      : value,
  )
  sortOrder: SortOrder = SortOrder.DESC;
}

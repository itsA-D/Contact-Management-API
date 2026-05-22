import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { ContactStatus } from '../entities/contact.entity';

export class CreateContactDto {
  @ApiProperty({ example: 'Amit', description: 'Contact first name' })
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  firstName: string;

  @ApiPropertyOptional({ example: 'Sharma', description: 'Contact last name' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  lastName?: string;

  @ApiProperty({
    example: 'amit@example.com',
    description: 'Unique email for active contacts (stored lowercase)',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toLowerCase().trim() : value,
  )
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiPropertyOptional({
    example: '+919876543210',
    description: 'Contact phone number',
  })
  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @ApiPropertyOptional({
    example: 'Acme Corp',
    description: 'Company name',
  })
  @IsOptional()
  @IsString()
  companyName?: string;

  @ApiPropertyOptional({
    enum: ContactStatus,
    description: 'Defaults to Active in the service when omitted',
  })
  @IsOptional()
  @IsEnum(ContactStatus)
  status?: ContactStatus;
}

import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

export class BulkGrantIndividualPermissionsDto {
  @Type(() => Number)
  @IsInt({ message: 'User ID must be a valid integer' })
  @Min(1, { message: 'User ID must be positive' })
  userId!: number;

  @IsArray()
  @ArrayNotEmpty({ message: 'At least one permission ID is required' })
  @ArrayUnique({ message: 'Duplicate permission IDs are not allowed' })
  @Type(() => Number)
  @IsInt({ each: true, message: 'Each permission ID must be a valid integer' })
  @Min(1, { each: true, message: 'Each permission ID must be positive' })
  permissionIds!: number[];

  @IsOptional()
  @IsISO8601({}, { message: 'expiresAt must be a valid ISO-8601 date string' })
  expiresAt?: string | null;

  @IsString()
  @IsNotEmpty({ message: 'A reason is required when granting individual access' })
  @MaxLength(500, { message: 'Reason must not exceed 500 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  reason!: string;
}

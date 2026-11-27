import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateTeamDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Team name cannot be empty' })
  @MaxLength(120, { message: 'Team name must not exceed 120 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000, {
    message: 'Description must not exceed 1000 characters',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  description?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Project Manager ID must be a valid integer' })
  @Min(1, { message: 'Project Manager ID must be positive' })
  pmId?: number;

  @IsOptional()
  @IsArray({ message: 'memberIds must be an array of user IDs' })
  @ArrayUnique({ message: 'Duplicate member IDs are not allowed in memberIds' })
  @Type(() => Number)
  @IsInt({ each: true, message: 'Each member ID must be a valid integer' })
  @Min(1, { each: true, message: 'Each member ID must be positive' })
  memberIds?: number[];
}

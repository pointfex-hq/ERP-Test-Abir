import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateProjectDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Project name cannot be empty' })
  @MaxLength(160)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  description?: string | null;

  @IsOptional()
  @IsDateString({}, { message: 'Start date must be a valid ISO date' })
  startDate?: string | null;

  @IsOptional()
  @IsDateString({}, { message: 'Deadline must be a valid ISO date' })
  deadline?: string | null;
}

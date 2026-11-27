import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  PROJECT_RESOURCE_TYPES,
  ProjectResourceType,
} from './project.constants';

export class InitialProjectResourceDto {
  @IsIn(PROJECT_RESOURCE_TYPES, {
    message: 'Invalid project resource type',
  })
  resourceType!: ProjectResourceType;

  @IsString()
  @IsNotEmpty({ message: 'Resource display name is required' })
  @MaxLength(160)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  displayName!: string;

  @IsString()
  @IsNotEmpty({ message: 'Resource URL is required' })
  @MaxLength(1000)
  @IsUrl(
    {
      protocols: ['http', 'https'],
      require_protocol: true,
      require_tld: false,
    },
    { message: 'Resource URL must be a valid http:// or https:// URL' },
  )
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  description?: string | null;
}

export class CreateProjectDto {
  @IsString()
  @IsNotEmpty({ message: 'Project name is required' })
  @MaxLength(160, { message: 'Project name must not exceed 160 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  description?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Team ID must be a valid integer' })
  @Min(1)
  teamId?: number | null;

  @IsOptional()
  @IsDateString({}, { message: 'Start date must be a valid ISO date' })
  startDate?: string | null;

  @IsOptional()
  @IsDateString({}, { message: 'Deadline must be a valid ISO date' })
  deadline?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InitialProjectResourceDto)
  resources?: InitialProjectResourceDto[];
}

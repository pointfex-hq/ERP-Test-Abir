import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';
import {
  PROJECT_RESOURCE_TYPES,
  ProjectResourceType,
} from './project.constants';

export class CreateProjectResourceDto {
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

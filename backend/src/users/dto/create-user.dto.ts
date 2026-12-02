import {
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { UserStatus } from '../../common/enums/user-status.enum';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty({ message: 'Full name is required' })
  @MaxLength(100, { message: 'Full name must not exceed 100 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  fullName!: string;

  @IsEmail({}, { message: 'Please provide a valid email address' })
  @MaxLength(150, { message: 'Email must not exceed 150 characters' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50, { message: 'Student ID must not exceed 50 characters' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  studentId?: string | null;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  @MaxLength(100, { message: 'Password must not exceed 100 characters' })
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20, { message: 'Phone number must not exceed 20 characters' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500, {
    message: 'Profile picture URL must not exceed 500 characters',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  profilePicture?: string | null;

  @Type(() => Number)
  @IsInt({ message: 'Role ID must be a valid integer' })
  @Min(1, { message: 'Role ID must be positive' })
  roleId!: number;

  @IsOptional()
  @IsEnum(UserStatus, {
    message: 'Status must be ACTIVE, INACTIVE, or SUSPENDED',
  })
  status?: UserStatus;
}

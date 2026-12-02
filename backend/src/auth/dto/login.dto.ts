import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class LoginDto {
  @ValidateIf((o: LoginDto) => !o.studentId)
  @IsEmail({}, { message: 'Please provide a valid email address' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email?: string;

  @ValidateIf((o: LoginDto) => !o.email)
  @IsString({ message: 'Please provide a valid Student ID' })
  @IsNotEmpty({ message: 'Student ID is required' })
  @MaxLength(50, { message: 'Student ID must not exceed 50 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  studentId?: string;

  @IsString()
  @IsNotEmpty({ message: 'Password is required' })
  password!: string;
}

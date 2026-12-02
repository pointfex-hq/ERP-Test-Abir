import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class ResetPasswordOtpDto {
  @IsString()
  @IsNotEmpty({ message: 'Student ID is required' })
  @MaxLength(50, { message: 'Student ID must not exceed 50 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  studentId!: string;

  @ValidateIf((o: ResetPasswordOtpDto) => !o.otp)
  @IsString()
  @IsNotEmpty({ message: 'Verification token is required' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  resetToken?: string;

  @ValidateIf((o: ResetPasswordOtpDto) => !o.resetToken)
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Matches(/^\d{6}$/, { message: 'OTP must be a 6-digit code' })
  otp?: string;

  @IsString()
  @MinLength(8, { message: 'New password must be at least 8 characters long' })
  @MaxLength(100, { message: 'New password must not exceed 100 characters' })
  newPassword!: string;
}

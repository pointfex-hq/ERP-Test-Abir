import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class ForgotPasswordRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Student ID is required' })
  @MaxLength(50, { message: 'Student ID must not exceed 50 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  studentId!: string;
}

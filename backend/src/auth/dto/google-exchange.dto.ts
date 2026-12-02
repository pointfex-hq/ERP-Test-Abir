import { IsNotEmpty, IsString } from 'class-validator';
import { Transform } from 'class-transformer';

export class GoogleExchangeDto {
  @IsString()
  @IsNotEmpty({ message: 'OAuth exchange code is required' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  code!: string;
}

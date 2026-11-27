import { IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateUserRoleDto {
  @Type(() => Number)
  @IsInt({ message: 'Role ID must be a valid integer' })
  @Min(1, { message: 'Role ID must be positive' })
  roleId!: number;
}

import { ArrayUnique, IsArray, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateRolePermissionsDto {
  @IsArray()
  @ArrayUnique({ message: 'Duplicate permission IDs are not allowed' })
  @Type(() => Number)
  @IsInt({ each: true, message: 'Each permission ID must be a valid integer' })
  @Min(1, { each: true, message: 'Each permission ID must be positive' })
  permissionIds!: number[];
}

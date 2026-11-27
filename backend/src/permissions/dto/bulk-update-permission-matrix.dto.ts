import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsInt,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class PermissionRoleAssignmentItemDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  permissionId!: number;

  @IsArray()
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  roleIds!: number[];
}

export class BulkUpdatePermissionMatrixDto {
  @IsArray()
  @ArrayNotEmpty({ message: 'At least one permission assignment is required' })
  @ValidateNested({ each: true })
  @Type(() => PermissionRoleAssignmentItemDto)
  assignments!: PermissionRoleAssignmentItemDto[];
}

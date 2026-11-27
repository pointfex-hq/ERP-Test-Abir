import { IsEnum } from 'class-validator';
import { UserStatus } from '../../common/enums/user-status.enum';

export class UpdateUserStatusDto {
  @IsEnum(UserStatus, {
    message: 'Status must be ACTIVE, INACTIVE, or SUSPENDED',
  })
  status!: UserStatus;
}

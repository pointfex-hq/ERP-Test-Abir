import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { UserStatus } from '../enums/user-status.enum';

export interface AuthenticatedUser {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  profilePicture: string | null;
  roleId: number;
  roleName: string;
  status: UserStatus;
  isProtected: boolean;
  permissions: string[];
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);

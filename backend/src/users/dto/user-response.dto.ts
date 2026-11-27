import { Role, User } from '@prisma/client';
import { UserStatus } from '../../common/enums/user-status.enum';

export class UserRoleSummaryDto {
  id!: number;
  name!: string;
  description!: string | null;
  isProtected!: boolean;
}

export class UserResponseDto {
  id!: number;
  fullName!: string;
  email!: string;
  phone!: string | null;
  profilePicture!: string | null;
  roleId!: number;
  role!: UserRoleSummaryDto;
  status!: UserStatus;
  isProtected!: boolean;
  isProtectedCeo!: boolean;
  permissions?: string[];
  createdAt!: Date;
  updatedAt!: Date;

  static fromEntity(
    user: User & { role: Role },
    permissions?: string[],
  ): UserResponseDto {
    return {
      id: Number(user.id),
      fullName: user.fullName,
      email: user.email,
      phone: user.phone ?? null,
      profilePicture: user.profilePicture ?? null,
      roleId: Number(user.roleId),
      role: {
        id: Number(user.role.id),
        name: user.role.name,
        description: user.role.description ?? null,
        isProtected: user.role.isProtected,
      },
      status: user.status as UserStatus,
      isProtected: user.isProtected,
      isProtectedCeo: user.isProtected,
      ...(permissions !== undefined ? { permissions } : {}),
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}

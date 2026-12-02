import { Role, User } from '@prisma/client';
import { UserStatus } from '../../common/enums/user-status.enum';
import {
  InvitationStatus,
  InvitationSummary,
} from '../../invitations/invitations.service';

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
  studentId!: string | null;
  phone!: string | null;
  profilePicture!: string | null;
  roleId!: number;
  role!: UserRoleSummaryDto;
  status!: UserStatus;
  isProtected!: boolean;
  isProtectedCeo!: boolean;
  invitationStatus?: InvitationStatus;
  invitationSentAt?: Date | null;
  invitationExpiresAt?: Date | null;
  invitationAcceptedAt?: Date | null;
  invitationRevokedAt?: Date | null;
  permissions?: string[];
  createdAt!: Date;
  updatedAt!: Date;

  static fromEntity(
    user: User & { role: Role },
    permissions?: string[],
    invitation?: InvitationSummary,
  ): UserResponseDto {
    return {
      id: Number(user.id),
      fullName: user.fullName,
      email: user.email,
      studentId: user.studentId ?? null,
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
      ...(invitation ? invitation : {}),
      ...(permissions !== undefined ? { permissions } : {}),
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}

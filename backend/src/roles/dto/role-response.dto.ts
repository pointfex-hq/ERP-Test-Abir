import { Role } from '@prisma/client';

export class RoleResponseDto {
  id!: number;
  name!: string;
  description!: string | null;
  isProtected!: boolean;
  userCount?: number;
  createdAt!: Date;
  updatedAt!: Date;

  static fromEntity(
    role: Role & { _count?: { users: number } },
  ): RoleResponseDto {
    return {
      id: Number(role.id),
      name: role.name,
      description: role.description ?? null,
      isProtected: role.isProtected,
      ...(role._count !== undefined ? { userCount: role._count.users } : {}),
      createdAt: role.createdAt,
      updatedAt: role.updatedAt,
    };
  }
}

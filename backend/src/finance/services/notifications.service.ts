import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';

export interface NotificationCreateInput {
  userId: bigint;
  type: string;
  title: string;
  message: string;
  link?: string | null;
  metadata?: Prisma.InputJsonValue;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForUser(actor: AuthenticatedUser, limit = 30) {
    const userId = BigInt(actor.id);
    const [unreadCount, items] = await Promise.all([
      this.prisma.notification.count({
        where: { userId, isRead: false },
      }),
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
    ]);

    return {
      unreadCount,
      items: items.map((n) => ({
        id: Number(n.id),
        type: n.type,
        title: n.title,
        message: n.message,
        link: n.link,
        metadata: (n.metadata as Record<string, unknown> | null) ?? null,
        isRead: n.isRead,
        readAt: n.readAt,
        createdAt: n.createdAt,
      })),
    };
  }

  async markAsRead(notificationId: number, actor: AuthenticatedUser) {
    const id = BigInt(notificationId);
    const existing = await this.prisma.notification.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Notification #${notificationId} not found`);
    }
    if (existing.userId !== BigInt(actor.id)) {
      throw new ForbiddenException('Cannot modify another user notification');
    }

    if (!existing.isRead) {
      await this.prisma.notification.update({
        where: { id },
        data: { isRead: true, readAt: new Date() },
      });
    }
    return { message: 'Notification marked as read' };
  }

  async markAllAsRead(actor: AuthenticatedUser) {
    await this.prisma.notification.updateMany({
      where: { userId: BigInt(actor.id), isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return { message: 'All notifications marked as read' };
  }

  async createManyInTx(
    tx: Prisma.TransactionClient,
    entries: NotificationCreateInput[],
  ) {
    if (entries.length === 0) return;
    await tx.notification.createMany({
      data: entries.map((e) => ({
        userId: e.userId,
        type: e.type,
        title: e.title,
        message: e.message,
        link: e.link ?? null,
        metadata: e.metadata ?? Prisma.JsonNull,
      })),
    });
  }

  /**
   * Find active users holding a given permission slug (or protected CEO fallback).
   */
  async findRecipientIdsByPermissionInTx(
    tx: Prisma.TransactionClient,
    permissionSlug: string,
    includeProtectedCeo = true,
  ): Promise<bigint[]> {
    const users = await tx.user.findMany({
      where: {
        status: 'ACTIVE',
        OR: [
          ...(includeProtectedCeo ? [{ isProtected: true }] : []),
          {
            role: {
              rolePermissions: {
                some: { permission: { slug: permissionSlug, isActive: true } },
              },
            },
          },
          {
            userPermissions: {
              some: {
                permission: { slug: permissionSlug, isActive: true },
                OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
              },
            },
          },
        ],
      },
      select: { id: true },
    });

    return users.map((u) => u.id);
  }
}

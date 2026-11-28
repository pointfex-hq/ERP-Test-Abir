import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthorizationService } from '../../authorization/authorization.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { PERMISSIONS } from '../../common/enums/permission.enum';
import { RequestContext } from '../../common/utils/request-context.util';
import {
  C_LEVEL_ROLE_NAMES,
  EXECUTIVE_CEO_OVERRIDE_WEIGHT,
  EXECUTIVE_EVAL_WEIGHTS,
  EXECUTIVE_PEER_COMPONENTS,
  EXECUTIVE_PEER_POOL_WITH_CEO,
  EXECUTIVE_PEER_WEIGHT,
  mapRoleNameToExecutiveComponent,
  round2,
} from '../performance.constants';
import { SubmitExecutiveEvaluationDto } from '../dto/performance-requests.dto';

@Injectable()
export class ExecutiveEvaluationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  async submitWeeklyComponent(
    dto: SubmitExecutiveEvaluationDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const effectiveSlugs = new Set(
      await this.authorizationService.getEffectivePermissions(actor.id),
    );
    const hasPerm =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_VIEW_ALL);
    if (!hasPerm) {
      throw new ForbiddenException(
        'You do not have permission to submit weekly executive evaluations',
      );
    }

    const component = mapRoleNameToExecutiveComponent(actor.roleName);
    if (!component) {
      throw new ForbiddenException(
        'Only C-level executives (CEO, CTO, CFO, CHRO, CPO) may submit executive evaluation components',
      );
    }

    const targetUserId = BigInt(dto.targetUserId);
    const periodId = BigInt(dto.evaluationPeriodId);
    const actorId = BigInt(actor.id);

    const [targetUser, period] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: targetUserId },
        select: { id: true, fullName: true, role: { select: { name: true } } },
      }),
      this.prisma.evaluationPeriod.findUnique({ where: { id: periodId } }),
    ]);

    if (!targetUser) {
      throw new NotFoundException(`Executive user #${dto.targetUserId} not found`);
    }
    if (!C_LEVEL_ROLE_NAMES.has(targetUser.role.name.toUpperCase())) {
      throw new BadRequestException(
        `Executive weekly evaluations apply only to C-level executives (${targetUser.fullName} has role ${targetUser.role.name})`,
      );
    }
    if (!period) {
      throw new NotFoundException(
        `Evaluation period #${dto.evaluationPeriodId} not found`,
      );
    }

    const existing = await this.prisma.executiveWeeklyEvaluation.findUnique({
      where: {
        targetUserId_evaluationPeriodId_component: {
          targetUserId,
          evaluationPeriodId: periodId,
          component,
        },
      },
    });
    if (existing && component !== 'CEO') {
      throw new ConflictException(
        `The ${component} component for ${targetUser.fullName} in "${period.label}" has already been submitted and cannot be modified`,
      );
    }

    const weight = EXECUTIVE_EVAL_WEIGHTS[component];

    const created = await this.prisma.$transaction(async (tx) => {
      const saved = existing
        ? await tx.executiveWeeklyEvaluation.update({
            where: { id: existing.id },
            data: {
              evaluatorId: actorId,
              score: dto.score,
              note: dto.note ?? existing.note,
            },
          })
        : await tx.executiveWeeklyEvaluation.create({
            data: {
              targetUserId,
              evaluationPeriodId: periodId,
              component,
              weight,
              evaluatorId: actorId,
              score: dto.score,
              note: dto.note ?? null,
            },
          });

      await tx.auditLog.create({
        data: {
          userId: actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'PERFORMANCE',
          action: existing ? 'EXEC_WEEKLY_EVAL_ADJUSTED' : 'EXEC_WEEKLY_EVAL_SUBMITTED',
          entityType: 'ExecutiveWeeklyEvaluation',
          entityId: String(saved.id),
          description: `${component} (${actor.fullName}) submitted weekly executive evaluation score ${dto.score} for ${targetUser.fullName} (${period.label})`,
          newValues: {
            targetUserId: Number(targetUserId),
            evaluationPeriodId: Number(periodId),
            component,
            weight,
            score: dto.score,
          },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });

      return saved;
    });

    return {
      id: Number(created.id),
      targetUserId: Number(created.targetUserId),
      evaluationPeriodId: Number(created.evaluationPeriodId),
      component: created.component,
      weight: created.weight,
      score: created.score,
      note: created.note,
      submittedAt: created.submittedAt,
    };
  }

  async listExecutiveWeeklyEvaluations(
    evaluationPeriodId: number | undefined,
    actor: AuthenticatedUser,
  ) {
    const effectiveSlugs = new Set(
      await this.authorizationService.getEffectivePermissions(actor.id),
    );
    const canViewAllExec =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_VIEW_ALL);

    if (!canViewAllExec) {
      throw new ForbiddenException(
        'You do not have permission to view executive weekly evaluations',
      );
    }

    const actorComponent = mapRoleNameToExecutiveComponent(actor.roleName);
    const canSubmitExec =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_VIEW_ALL);

    const period = evaluationPeriodId
      ? await this.prisma.evaluationPeriod.findUnique({
          where: { id: BigInt(evaluationPeriodId) },
        })
      : await this.prisma.evaluationPeriod.findFirst({
          orderBy: { startAt: 'desc' },
        });

    const executives = await this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        role: { name: { in: [...EXECUTIVE_PEER_COMPONENTS] } },
      },
      include: { role: { select: { id: true, name: true } } },
      orderBy: { roleId: 'asc' },
    });

    const evalRows = period
      ? await this.prisma.executiveWeeklyEvaluation.findMany({
          where: { evaluationPeriodId: period.id },
          include: {
            evaluator: { select: { id: true, fullName: true } },
          },
        })
      : [];

    const byTarget = new Map<string, typeof evalRows>();
    for (const row of evalRows) {
      const k = row.targetUserId.toString();
      const arr = byTarget.get(k) ?? [];
      arr.push(row);
      byTarget.set(k, arr);
    }

    return {
      evaluationPeriod: period
        ? {
            id: Number(period.id),
            periodKey: period.periodKey,
            label: period.label,
            startAt: period.startAt,
            endAt: period.endAt,
          }
        : null,
      actorComponent,
      executives: executives.map((exec) => {
        const rows = byTarget.get(exec.id.toString()) ?? [];
        const ceoItem = rows.find((r) => r.component === 'CEO');
        const peerItems = rows.filter((r) => r.component !== 'CEO');

        let executiveKpi: number | null = null;
        if (ceoItem) {
          if (peerItems.length === 0) {
            executiveKpi = round2(ceoItem.score);
          } else {
            const peerWeightEach = EXECUTIVE_PEER_POOL_WITH_CEO / peerItems.length;
            executiveKpi = round2(
              ceoItem.score * EXECUTIVE_CEO_OVERRIDE_WEIGHT +
                peerItems.reduce((acc, r) => acc + r.score * peerWeightEach, 0),
            );
          }
        } else if (peerItems.length > 0) {
          executiveKpi = round2(
            peerItems.reduce((acc, r) => acc + r.score, 0) / peerItems.length,
          );
        }

        const status = rows.length > 0 ? 'AVAILABLE' : 'PENDING';
        const peerShareDisplay = ceoItem
          ? round2(EXECUTIVE_PEER_POOL_WITH_CEO / Math.max(1, peerItems.length))
          : EXECUTIVE_PEER_WEIGHT;

        const componentsMap = new Map(rows.map((r) => [r.component, r]));
        const components = EXECUTIVE_PEER_COMPONENTS.map((comp) => {
          const item = componentsMap.get(comp);
          return {
            component: comp,
            weight: peerShareDisplay,
            score: item?.score ?? null,
            note: item?.note ?? null,
            submittedAt: item?.submittedAt ?? null,
            evaluatorName: item?.evaluator?.fullName ?? null,
            status: item ? 'APPROVED' : 'PENDING',
          };
        });

        const actorAlreadySubmitted = actorComponent
          ? actorComponent !== 'CEO' && componentsMap.has(actorComponent)
          : true;

        return {
          user: {
            id: Number(exec.id),
            fullName: exec.fullName,
            email: exec.email,
            profilePicture: exec.profilePicture,
            roleName: exec.role.name,
          },
          executiveKpi,
          status,
          ceoOverride: ceoItem
            ? {
                score: ceoItem.score,
                weight: EXECUTIVE_CEO_OVERRIDE_WEIGHT,
                note: ceoItem.note,
                submittedAt: ceoItem.submittedAt,
                evaluatorName: ceoItem.evaluator?.fullName ?? null,
              }
            : null,
          components,
          canActorSubmit:
            Boolean(period) &&
            canSubmitExec &&
            Boolean(actorComponent) &&
            !actorAlreadySubmitted,
        };
      }),
    };
  }
}

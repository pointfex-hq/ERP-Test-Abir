import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  RequireAnyPermission,
  RequirePermissions,
} from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { extractRequestContext } from '../common/utils/request-context.util';
import { TasksService } from './tasks.service';
import { TaskCollaborationService } from './services/task-collaboration.service';
import {
  AssignTaskDto,
  ChangeTaskStatusDto,
  CreateTaskAttachmentDto,
  CreateTaskCommentDto,
  CreateTaskDto,
  GrantTaskDelegationDto,
  QueryTasksDto,
  ReviewTaskDto,
  SubmitReviewDto,
  UpdateTaskCommentDto,
  UpdateTaskDto,
} from './dto/task-requests.dto';

const TASK_MANAGEMENT_ENTRY_PERMISSIONS = [
  PERMISSIONS.TASKS_VIEW_ALL,
  PERMISSIONS.TASKS_CREATE,
  PERMISSIONS.TASKS_ASSIGN_TO_PM,
  PERMISSIONS.TASKS_ASSIGN_TO_MEMBER,
  PERMISSIONS.TASKS_DELEGATE,
  PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
] as const;

@Controller('tasks')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TasksController {
  constructor(
    private readonly tasksService: TasksService,
    private readonly collaborationService: TaskCollaborationService,
  ) {}

  @Get('my-tasks')
  @RequirePermissions(PERMISSIONS.TASKS_VIEW)
  getMyTasks(
    @Query() query: QueryTasksDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.tasksService.getMyTasks(query, actor);
  }

  @Get('overview')
  @RequireAnyPermission(...TASK_MANAGEMENT_ENTRY_PERMISSIONS)
  getOverview(@CurrentUser() actor: AuthenticatedUser) {
    return this.tasksService.getManagementOverview(actor);
  }

  @Get('assignable-projects')
  @RequireAnyPermission(...TASK_MANAGEMENT_ENTRY_PERMISSIONS)
  getAssignableProjects(@CurrentUser() actor: AuthenticatedUser) {
    return this.tasksService.getAssignableProjects(actor);
  }

  @Get('eligible-assignees')
  @RequireAnyPermission(...TASK_MANAGEMENT_ENTRY_PERMISSIONS)
  getEligibleAssignees(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('projectId') projectId?: string,
  ) {
    const parsedProjectId =
      projectId && !Number.isNaN(Number(projectId))
        ? Number(projectId)
        : undefined;
    return this.tasksService.getEligibleAssignees(actor, parsedProjectId);
  }

  @Get('delegations')
  @RequireAnyPermission(
    PERMISSIONS.TASKS_DELEGATE,
    PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
    PERMISSIONS.TASKS_VIEW_ALL,
    PERMISSIONS.PERMISSIONS_MANAGE_INDIVIDUAL_ASSIGNMENTS,
  )
  listDelegations(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('projectId') projectId?: string,
  ) {
    const parsedProjectId =
      projectId && !Number.isNaN(Number(projectId))
        ? Number(projectId)
        : undefined;
    return this.collaborationService.listDelegations(actor, parsedProjectId);
  }

  @Post('delegations')
  @RequireAnyPermission(
    PERMISSIONS.TASKS_DELEGATE,
    PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
    PERMISSIONS.PERMISSIONS_MANAGE_INDIVIDUAL_ASSIGNMENTS,
  )
  grantDelegation(
    @Body() dto: GrantTaskDelegationDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.collaborationService.grantDelegation(
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Delete('delegations/:grantId')
  @RequireAnyPermission(
    PERMISSIONS.TASKS_DELEGATE,
    PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
    PERMISSIONS.PERMISSIONS_MANAGE_INDIVIDUAL_ASSIGNMENTS,
  )
  revokeDelegation(
    @Param('grantId', ParseIntPipe) grantId: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.collaborationService.revokeDelegation(
      grantId,
      actor,
      extractRequestContext(req),
    );
  }

  @Get()
  @RequireAnyPermission(...TASK_MANAGEMENT_ENTRY_PERMISSIONS)
  findAll(
    @Query() query: QueryTasksDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.tasksService.getManagedTasks(query, actor);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.TASKS_VIEW)
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.tasksService.findOne(id, actor, extractRequestContext(req));
  }

  @Post()
  @RequireAnyPermission(
    PERMISSIONS.TASKS_CREATE,
    PERMISSIONS.TASKS_DELEGATE,
    PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
  )
  create(
    @Body() dto: CreateTaskDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.tasksService.create(dto, actor, extractRequestContext(req));
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.TASKS_UPDATE)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTaskDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.tasksService.update(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.TASKS_DELETE)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
    @Query('force') force?: string,
  ) {
    return this.tasksService.remove(
      id,
      actor,
      extractRequestContext(req),
      force === 'true',
    );
  }

  @Post(':id/assign')
  @RequireAnyPermission(
    PERMISSIONS.TASKS_ASSIGN_TO_PM,
    PERMISSIONS.TASKS_ASSIGN_TO_MEMBER,
    PERMISSIONS.TASKS_DELEGATE,
    PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
  )
  assign(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignTaskDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.tasksService.assign(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Get(':id/assignments')
  @RequirePermissions(PERMISSIONS.TASKS_VIEW)
  getAssignments(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.tasksService.getAssignments(id, actor);
  }

  @Patch(':id/status')
  @RequireAnyPermission(
    PERMISSIONS.TASKS_CHANGE_STATUS,
    PERMISSIONS.TASKS_UPDATE,
  )
  changeStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChangeTaskStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.tasksService.changeStatus(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Post(':id/submit-review')
  @RequireAnyPermission(
    PERMISSIONS.TASKS_SUBMIT_REVIEW,
    PERMISSIONS.TASKS_CHANGE_STATUS,
  )
  submitReview(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitReviewDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.tasksService.submitForReview(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Post(':id/review')
  @RequirePermissions(PERMISSIONS.TASKS_REVIEW)
  reviewTask(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewTaskDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.tasksService.reviewTask(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Post(':id/reopen')
  @RequireAnyPermission(PERMISSIONS.TASKS_REVIEW, PERMISSIONS.TASKS_VIEW_ALL)
  reopenTask(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: SubmitReviewDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.tasksService.reopenTask(
      id,
      body?.note ?? undefined,
      actor,
      extractRequestContext(req),
    );
  }

  @Get(':id/history')
  @RequireAnyPermission(
    PERMISSIONS.TASKS_VIEW,
    PERMISSIONS.TASKS_VIEW_HISTORY,
  )
  getHistory(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.tasksService.getHistory(id, actor);
  }

  @Get(':id/comments')
  @RequirePermissions(PERMISSIONS.TASKS_VIEW)
  listComments(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.collaborationService.listComments(id, actor);
  }

  @Post(':id/comments')
  @RequirePermissions(PERMISSIONS.TASKS_MANAGE_COMMENTS)
  addComment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateTaskCommentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.collaborationService.addComment(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Patch(':id/comments/:commentId')
  @RequirePermissions(PERMISSIONS.TASKS_MANAGE_COMMENTS)
  updateComment(
    @Param('id', ParseIntPipe) id: number,
    @Param('commentId', ParseIntPipe) commentId: number,
    @Body() dto: UpdateTaskCommentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.collaborationService.updateComment(
      id,
      commentId,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Delete(':id/comments/:commentId')
  @RequirePermissions(PERMISSIONS.TASKS_MANAGE_COMMENTS)
  deleteComment(
    @Param('id', ParseIntPipe) id: number,
    @Param('commentId', ParseIntPipe) commentId: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.collaborationService.deleteComment(
      id,
      commentId,
      actor,
      extractRequestContext(req),
    );
  }

  @Get(':id/attachments')
  @RequirePermissions(PERMISSIONS.TASKS_VIEW)
  listAttachments(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.collaborationService.listAttachments(id, actor);
  }

  @Post(':id/attachments')
  @RequirePermissions(PERMISSIONS.TASKS_MANAGE_ATTACHMENTS)
  addAttachment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateTaskAttachmentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.collaborationService.addAttachment(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Delete(':id/attachments/:attachmentId')
  @RequirePermissions(PERMISSIONS.TASKS_MANAGE_ATTACHMENTS)
  deleteAttachment(
    @Param('id', ParseIntPipe) id: number,
    @Param('attachmentId', ParseIntPipe) attachmentId: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.collaborationService.deleteAttachment(
      id,
      attachmentId,
      actor,
      extractRequestContext(req),
    );
  }
}

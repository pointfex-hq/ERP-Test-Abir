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
import { ProjectsService } from './projects.service';
import { ProjectAssignmentService } from './services/project-assignment.service';
import { ProjectSnapshotService } from './services/project-snapshot.service';
import { ProjectResourceService } from './services/project-resource.service';
import { ProjectMilestoneService } from './services/project-milestone.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { QueryProjectsDto } from './dto/query-projects.dto';
import { AssignTeamDto } from './dto/assign-team.dto';
import { UnarchiveProjectDto } from './dto/update-project-status.dto';
import { CreateProjectResourceDto } from './dto/create-project-resource.dto';
import { UpdateProjectResourceDto } from './dto/update-project-resource.dto';
import { CreateProjectMilestoneDto } from './dto/create-project-milestone.dto';
import { UpdateProjectMilestoneDto } from './dto/update-project-milestone.dto';
import {
  AssignableTeamDto,
  PaginatedProjectsResponseDto,
  ProjectDetailDto,
  ProjectMilestoneDto,
  ProjectResourceDto,
  ProjectSummaryDto,
  ProjectTeamSnapshotDto,
} from './dto/project-response.dto';

@Controller('projects')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ProjectsController {
  constructor(
    private readonly projectsService: ProjectsService,
    private readonly assignmentService: ProjectAssignmentService,
    private readonly snapshotService: ProjectSnapshotService,
    private readonly resourceService: ProjectResourceService,
    private readonly milestoneService: ProjectMilestoneService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.PROJECTS_VIEW)
  findAll(
    @Query() query: QueryProjectsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedProjectsResponseDto> {
    return this.projectsService.findAll(query, actor);
  }

  @Get('my-projects')
  @RequirePermissions(PERMISSIONS.PROJECTS_VIEW)
  getMyProjects(
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ProjectSummaryDto[]> {
    return this.projectsService.getMyProjects(actor);
  }

  @Get('available-teams')
  @RequireAnyPermission(
    PERMISSIONS.PROJECTS_VIEW,
    PERMISSIONS.PROJECTS_CREATE,
    PERMISSIONS.PROJECTS_ASSIGN_TEAM,
  )
  getAvailableTeams(): Promise<AssignableTeamDto[]> {
    return this.assignmentService.getAvailableTeams();
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.PROJECTS_VIEW)
  findOne(@Param('id', ParseIntPipe) id: number): Promise<ProjectDetailDto> {
    return this.projectsService.findOne(id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.PROJECTS_CREATE)
  create(
    @Body() dto: CreateProjectDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<ProjectDetailDto> {
    return this.projectsService.create(dto, actor, extractRequestContext(req));
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.PROJECTS_UPDATE)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProjectDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<ProjectDetailDto> {
    return this.projectsService.update(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.PROJECTS_DELETE)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
    @Query('force') force?: string,
  ): Promise<{ message: string }> {
    return this.projectsService.remove(
      id,
      actor,
      extractRequestContext(req),
      force === 'true',
    );
  }

  @Post(':id/assign-team')
  @RequirePermissions(PERMISSIONS.PROJECTS_ASSIGN_TEAM)
  assignTeam(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignTeamDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<ProjectDetailDto> {
    return this.projectsService.assignTeam(
      id,
      dto.teamId,
      actor,
      extractRequestContext(req),
    );
  }

  @Post(':id/archive')
  @RequirePermissions(PERMISSIONS.PROJECTS_CHANGE_STATUS)
  archive(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<ProjectDetailDto> {
    return this.projectsService.archive(id, actor, extractRequestContext(req));
  }

  @Post(':id/unarchive')
  @RequirePermissions(PERMISSIONS.PROJECTS_CHANGE_STATUS)
  unarchive(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UnarchiveProjectDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<ProjectDetailDto> {
    return this.projectsService.unarchive(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Get(':id/team')
  @RequireAnyPermission(
    PERMISSIONS.PROJECTS_VIEW,
    PERMISSIONS.PROJECTS_VIEW_HISTORY,
  )
  getTeamSnapshot(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<ProjectTeamSnapshotDto | null> {
    return this.snapshotService.getProjectTeamSnapshot(id);
  }

  @Get(':id/activity')
  @RequireAnyPermission(
    PERMISSIONS.PROJECTS_VIEW,
    PERMISSIONS.PROJECTS_VIEW_HISTORY,
  )
  getActivity(@Param('id', ParseIntPipe) id: number) {
    return this.projectsService.getActivity(id);
  }

  @Get(':id/resources')
  @RequirePermissions(PERMISSIONS.PROJECTS_VIEW)
  listResources(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<ProjectResourceDto[]> {
    return this.resourceService.list(id);
  }

  @Post(':id/resources')
  @RequirePermissions(PERMISSIONS.PROJECTS_MANAGE_RESOURCES)
  addResource(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateProjectResourceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<ProjectResourceDto> {
    return this.resourceService.add(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Patch(':id/resources/:resourceId')
  @RequirePermissions(PERMISSIONS.PROJECTS_MANAGE_RESOURCES)
  updateResource(
    @Param('id', ParseIntPipe) id: number,
    @Param('resourceId', ParseIntPipe) resourceId: number,
    @Body() dto: UpdateProjectResourceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<ProjectResourceDto> {
    return this.resourceService.update(
      id,
      resourceId,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Delete(':id/resources/:resourceId')
  @RequirePermissions(PERMISSIONS.PROJECTS_MANAGE_RESOURCES)
  removeResource(
    @Param('id', ParseIntPipe) id: number,
    @Param('resourceId', ParseIntPipe) resourceId: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<{ message: string }> {
    return this.resourceService.remove(
      id,
      resourceId,
      actor,
      extractRequestContext(req),
    );
  }

  @Get(':id/milestones')
  @RequirePermissions(PERMISSIONS.PROJECTS_VIEW)
  listMilestones(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<ProjectMilestoneDto[]> {
    return this.milestoneService.list(id);
  }

  @Post(':id/milestones')
  @RequirePermissions(PERMISSIONS.PROJECTS_MANAGE_MILESTONES)
  createMilestone(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateProjectMilestoneDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<ProjectMilestoneDto> {
    return this.milestoneService.create(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Patch(':id/milestones/:milestoneId')
  @RequirePermissions(PERMISSIONS.PROJECTS_MANAGE_MILESTONES)
  updateMilestone(
    @Param('id', ParseIntPipe) id: number,
    @Param('milestoneId', ParseIntPipe) milestoneId: number,
    @Body() dto: UpdateProjectMilestoneDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<ProjectMilestoneDto> {
    return this.milestoneService.update(
      id,
      milestoneId,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Delete(':id/milestones/:milestoneId')
  @RequirePermissions(PERMISSIONS.PROJECTS_MANAGE_MILESTONES)
  removeMilestone(
    @Param('id', ParseIntPipe) id: number,
    @Param('milestoneId', ParseIntPipe) milestoneId: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<{ message: string }> {
    return this.milestoneService.remove(
      id,
      milestoneId,
      actor,
      extractRequestContext(req),
    );
  }
}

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
import { TeamsService } from './teams.service';
import { CreateTeamDto } from './dto/create-team.dto';
import { UpdateTeamDto } from './dto/update-team.dto';
import { QueryTeamsDto } from './dto/query-teams.dto';
import { AddTeamMembersDto } from './dto/add-team-members.dto';
import { ChangeTeamPmDto } from './dto/change-team-pm.dto';
import {
  PaginatedTeamsResponseDto,
  TeamDetailResponseDto,
  TeamResponseDto,
  TeamStatsDto,
  TeamUserSummaryDto,
} from './dto/team-response.dto';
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

@Controller('teams')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.TEAMS_VIEW)
  findAll(
    @Query() query: QueryTeamsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedTeamsResponseDto> {
    return this.teamsService.findAll(query, actor);
  }

  @Get('my-teams')
  @RequirePermissions(PERMISSIONS.TEAMS_VIEW)
  getMyTeams(
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<TeamResponseDto[]> {
    return this.teamsService.getMyTeams(actor);
  }

  @Get('summary')
  @RequirePermissions(PERMISSIONS.TEAMS_VIEW)
  getSummary(
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<TeamStatsDto> {
    return this.teamsService.getSummary(actor.id);
  }

  @Get('assignable-pms')
  @RequireAnyPermission(
    PERMISSIONS.TEAMS_VIEW,
    PERMISSIONS.TEAMS_CREATE,
    PERMISSIONS.TEAMS_UPDATE,
    PERMISSIONS.TEAMS_ASSIGN_PM,
  )
  getAssignablePms(
    @Query('search') search?: string,
  ): Promise<TeamUserSummaryDto[]> {
    return this.teamsService.getAssignablePms(search);
  }

  @Get('assignable-members')
  @RequireAnyPermission(
    PERMISSIONS.TEAMS_VIEW,
    PERMISSIONS.TEAMS_CREATE,
    PERMISSIONS.TEAMS_MANAGE_MEMBERS,
  )
  getAssignableMembers(
    @Query('search') search?: string,
  ): Promise<TeamUserSummaryDto[]> {
    return this.teamsService.getAssignableMembers(search);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.TEAMS_VIEW)
  findOne(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<TeamDetailResponseDto> {
    return this.teamsService.findOne(id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.TEAMS_CREATE)
  create(
    @Body() dto: CreateTeamDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<TeamDetailResponseDto> {
    return this.teamsService.create(dto, actor, extractRequestContext(req));
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.TEAMS_UPDATE)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTeamDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<TeamDetailResponseDto> {
    return this.teamsService.update(id, dto, actor, extractRequestContext(req));
  }

  @Patch(':id/pm')
  @RequirePermissions(PERMISSIONS.TEAMS_ASSIGN_PM)
  changePm(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChangeTeamPmDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<TeamDetailResponseDto> {
    return this.teamsService.changePm(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Post(':id/members')
  @RequirePermissions(PERMISSIONS.TEAMS_MANAGE_MEMBERS)
  addMembers(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AddTeamMembersDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<TeamDetailResponseDto> {
    return this.teamsService.addMembers(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Delete(':id/members/:userId')
  @RequirePermissions(PERMISSIONS.TEAMS_MANAGE_MEMBERS)
  removeMember(
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<TeamDetailResponseDto> {
    return this.teamsService.removeMember(
      id,
      userId,
      actor,
      extractRequestContext(req),
    );
  }

  @Post(':id/dissolve')
  @RequirePermissions(PERMISSIONS.TEAMS_DISSOLVE)
  dissolve(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<TeamDetailResponseDto> {
    return this.teamsService.dissolve(id, actor, extractRequestContext(req));
  }

  @Post(':id/undissolve')
  @RequirePermissions(PERMISSIONS.TEAMS_DISSOLVE)
  undissolve(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<TeamDetailResponseDto> {
    return this.teamsService.undissolve(id, actor, extractRequestContext(req));
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.TEAMS_DELETE)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
    @Query('force') force?: string,
  ): Promise<{ message: string }> {
    return this.teamsService.remove(
      id,
      actor,
      extractRequestContext(req),
      force === 'true',
    );
  }
}

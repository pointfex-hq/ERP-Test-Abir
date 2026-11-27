import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { PermissionsService } from './permissions.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { extractRequestContext } from '../common/utils/request-context.util';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto';
import { BulkUpdatePermissionMatrixDto } from './dto/bulk-update-permission-matrix.dto';
import { GrantIndividualPermissionDto } from './dto/grant-individual-permission.dto';
import { BulkGrantIndividualPermissionsDto } from './dto/bulk-grant-individual-permissions.dto';
import { SearchAssignableUsersDto } from './dto/search-assignable-users.dto';

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Get('modules')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_VIEW)
  getModules() {
    return this.permissionsService.getModules();
  }

  @Get('permissions')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_VIEW)
  getGroupedPermissions() {
    return this.permissionsService.getPermissionsGroupedByModule();
  }

  @Get('permissions/individual-grants')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_VIEW)
  getIndividualGrants(
    @Query('status') status?: 'active' | 'expired' | 'all',
  ) {
    return this.permissionsService.getIndividualGrants(status);
  }

  @Get('permissions/users/search')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_MANAGE_INDIVIDUAL_ASSIGNMENTS)
  searchUsers(@Query() query: SearchAssignableUsersDto) {
    return this.permissionsService.searchAssignableUsers(query.search);
  }

  @Get('permissions/:id')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_VIEW)
  getPermissionById(@Param('id', ParseIntPipe) id: number) {
    return this.permissionsService.getPermissionById(id);
  }

  @Put('permissions/role-assignments')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_MANAGE_ROLE_ASSIGNMENTS)
  bulkUpdateMatrix(
    @Body() dto: BulkUpdatePermissionMatrixDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.permissionsService.bulkUpdateMatrix(
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Post('permissions/individual-grants/bulk')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_MANAGE_INDIVIDUAL_ASSIGNMENTS)
  bulkGrantIndividualPermissions(
    @Body() dto: BulkGrantIndividualPermissionsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.permissionsService.bulkGrantIndividualPermissions(
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Post('permissions/individual-grants')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_MANAGE_INDIVIDUAL_ASSIGNMENTS)
  grantIndividualPermission(
    @Body() dto: GrantIndividualPermissionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.permissionsService.grantIndividualPermission(
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Delete('permissions/individual-grants/:id')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_MANAGE_INDIVIDUAL_ASSIGNMENTS)
  revokeIndividualPermission(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.permissionsService.revokeIndividualPermission(
      id,
      actor,
      extractRequestContext(req),
    );
  }

  @Get('roles/:id/permissions')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_VIEW)
  getRolePermissions(@Param('id', ParseIntPipe) id: number) {
    return this.permissionsService.getRolePermissions(id);
  }

  @Put('roles/:id/permissions')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_MANAGE_ROLE_ASSIGNMENTS)
  updateRolePermissions(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.permissionsService.updateRolePermissions(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Get('users/:id/permissions')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_VIEW)
  getUserPermissions(@Param('id', ParseIntPipe) id: number) {
    return this.permissionsService.getUserPermissions(id);
  }
}

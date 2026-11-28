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
import { PaginatedUsersResponse, UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { extractRequestContext } from '../common/utils/request-context.util';

@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @RequirePermissions(PERMISSIONS.PEOPLE_CREATE)
  create(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<UserResponseDto> {
    return this.usersService.create(dto, actor, extractRequestContext(req));
  }

  @Get()
  @RequirePermissions(PERMISSIONS.PEOPLE_VIEW)
  findAll(@Query() query: QueryUsersDto): Promise<PaginatedUsersResponse> {
    return this.usersService.findAll(query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.PEOPLE_VIEW)
  findOne(@Param('id', ParseIntPipe) id: number): Promise<UserResponseDto> {
    return this.usersService.findOne(id);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.PEOPLE_UPDATE)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<UserResponseDto> {
    return this.usersService.update(id, dto, actor, extractRequestContext(req));
  }

  @Patch(':id/role')
  @RequirePermissions(PERMISSIONS.PEOPLE_CHANGE_ROLE)
  updateRole(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserRoleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<UserResponseDto> {
    return this.usersService.updateRole(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Patch(':id/status')
  @RequirePermissions(PERMISSIONS.PEOPLE_CHANGE_STATUS)
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<UserResponseDto> {
    return this.usersService.updateStatus(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.PEOPLE_DELETE)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
    @Query('force') force?: string,
  ): Promise<{ message: string }> {
    return this.usersService.remove(
      id,
      actor,
      extractRequestContext(req),
      force === 'true',
    );
  }
}

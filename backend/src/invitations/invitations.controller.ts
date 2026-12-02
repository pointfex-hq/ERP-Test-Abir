import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import {
  InvitationSummary,
  InvitationValidationResponse,
  InvitationsService,
} from './invitations.service';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequireAnyPermission } from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { extractRequestContext } from '../common/utils/request-context.util';

@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitationsService: InvitationsService) {}

  @Post(':userId/send')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequireAnyPermission(PERMISSIONS.PEOPLE_CREATE, PERMISSIONS.PEOPLE_UPDATE)
  @HttpCode(HttpStatus.OK)
  sendInvitation(
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<InvitationSummary> {
    return this.invitationsService.sendOrResendInvitation(
      userId,
      actor,
      false,
      extractRequestContext(req),
    );
  }

  @Post(':userId/resend')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequireAnyPermission(PERMISSIONS.PEOPLE_CREATE, PERMISSIONS.PEOPLE_UPDATE)
  @HttpCode(HttpStatus.OK)
  resendInvitation(
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<InvitationSummary> {
    return this.invitationsService.sendOrResendInvitation(
      userId,
      actor,
      true,
      extractRequestContext(req),
    );
  }

  @Post(':userId/revoke')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequireAnyPermission(PERMISSIONS.PEOPLE_CREATE, PERMISSIONS.PEOPLE_UPDATE)
  @HttpCode(HttpStatus.OK)
  revokeInvitation(
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<InvitationSummary> {
    return this.invitationsService.revokeInvitation(
      userId,
      actor,
      extractRequestContext(req),
    );
  }

  @Get('accept')
  validateToken(
    @Query('token') token: string,
    @Req() req: Request,
  ): Promise<InvitationValidationResponse> {
    return this.invitationsService.validateInvitationToken(
      token,
      extractRequestContext(req),
    );
  }

  @Post('accept')
  @HttpCode(HttpStatus.OK)
  acceptInvitation(
    @Body() dto: AcceptInvitationDto,
    @Req() req: Request,
  ): Promise<{ message: string }> {
    return this.invitationsService.acceptInvitation(
      dto,
      extractRequestContext(req),
    );
  }
}

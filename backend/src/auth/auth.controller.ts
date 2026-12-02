import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AuthService, LoginResponse } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { PasswordRecoveryDto } from './dto/password-recovery.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ForgotPasswordRequestDto } from './dto/forgot-password-request.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResetPasswordOtpDto } from './dto/reset-password-otp.dto';
import { GoogleExchangeDto } from './dto/google-exchange.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { UserResponseDto } from '../users/dto/user-response.dto';
import { extractRequestContext } from '../common/utils/request-context.util';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(
    @Body() dto: LoginDto,
    @Req() req: Request,
  ): Promise<LoginResponse> {
    return this.authService.login(dto, extractRequestContext(req));
  }

  @Get('google')
  async googleLogin(@Res() res: Response): Promise<void> {
    const authUrl = await this.authService.getGoogleAuthUrl();
    res.redirect(302, authUrl);
  }

  @Get('google/callback')
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const { redirectUrl } = await this.authService.handleGoogleCallback(
      { code, state, error },
      extractRequestContext(req),
    );
    res.redirect(302, redirectUrl);
  }

  @Post('google/exchange')
  @HttpCode(HttpStatus.OK)
  exchangeGoogleCode(
    @Body() dto: GoogleExchangeDto,
    @Req() req: Request,
  ): Promise<LoginResponse> {
    return this.authService.exchangeGoogleCode(dto, extractRequestContext(req));
  }

  @Post('forgot-password/request')
  @HttpCode(HttpStatus.OK)
  requestOtpPasswordReset(
    @Body() dto: ForgotPasswordRequestDto,
    @Req() req: Request,
  ): Promise<{ message: string }> {
    return this.authService.requestOtpPasswordReset(
      dto,
      extractRequestContext(req),
    );
  }

  @Post('forgot-password/verify')
  @HttpCode(HttpStatus.OK)
  verifyOtp(
    @Body() dto: VerifyOtpDto,
    @Req() req: Request,
  ): Promise<{ verified: boolean; resetToken: string; message: string }> {
    return this.authService.verifyOtp(dto, extractRequestContext(req));
  }

  @Post('forgot-password/reset')
  @HttpCode(HttpStatus.OK)
  resetPasswordWithOtp(
    @Body() dto: ResetPasswordOtpDto,
    @Req() req: Request,
  ): Promise<{ message: string }> {
    return this.authService.resetPasswordWithOtp(
      dto,
      extractRequestContext(req),
    );
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  logout(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Headers('authorization') authHeader?: string,
  ): Promise<{ message: string }> {
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7)
      : undefined;
    return this.authService.logout(token, user, extractRequestContext(req));
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthenticatedUser): Promise<UserResponseDto> {
    return this.authService.getProfile(user.id);
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  updateOwnProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
    @Req() req: Request,
  ): Promise<UserResponseDto> {
    return this.authService.updateOwnProfile(
      user,
      dto,
      extractRequestContext(req),
    );
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
  ): Promise<{ message: string }> {
    return this.authService.changePassword(
      user,
      dto,
      extractRequestContext(req),
    );
  }

  @Post('password-recovery')
  @HttpCode(HttpStatus.OK)
  requestPasswordRecovery(
    @Body() dto: PasswordRecoveryDto,
    @Req() req: Request,
  ): Promise<{ message: string }> {
    return this.authService.requestPasswordRecovery(
      dto,
      extractRequestContext(req),
    );
  }
}

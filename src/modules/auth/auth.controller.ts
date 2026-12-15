import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  CurrentTenant,
  CurrentTenantScope,
  CurrentUser,
  Public,
} from '../../common/decorators';
import type {
  AuthenticatedUser,
  TenantContext,
  TenantScope,
} from '../../common/interfaces';
import { extractRequestMeta } from '../../common/utils';
import { isPlatformMasterAdminHostFromRequest } from '../../common/utils/tenant-slug.util';
import { AuthService, LoginResult } from './auth.service';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @CurrentTenant() tenant?: TenantContext,
  ): Promise<LoginResult> {
    return this.authService.login(
      dto,
      extractRequestMeta(req),
      tenant,
      isPlatformMasterAdminHostFromRequest(req),
    );
  }

  @Get('me')
  getProfile(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope | undefined,
  ): { user: AuthenticatedUser; scope: TenantScope | undefined } {
    return { user, scope };
  }
}

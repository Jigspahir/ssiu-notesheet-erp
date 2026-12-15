import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  CurrentUser,
  Public,
  SkipTenantCheck,
  SuperAdminOnly,
} from '../../common/decorators';
import type { AuthenticatedUser } from '../../common/interfaces';
import { extractRequestMeta } from '../../common/utils';
import { resolveTenantSlugFromRequest } from '../../common/utils/tenant-slug.util';
import {
  CreateUniversityTenantDto,
  UpdateUniversityTenantDto,
} from './dto/tenants.dto';
import type { TenantDomainProvisioningResult } from './tenant-domain-provisioning.service';
import {
  PublicTenantBranding,
  SuperAdminTenantItem,
  TenantsService,
} from './tenants.service';

@Controller('tenants')
@SkipTenantCheck()
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Public()
  @Get('resolve')
  resolveTenant(
    @Query('slug') slugQuery: string | undefined,
    @Req() req: Request,
  ): Promise<PublicTenantBranding> {
    const { slug } = resolveTenantSlugFromRequest(req, slugQuery);
    return this.tenantsService.resolveBySlug(slug);
  }

  @Get()
  @SuperAdminOnly()
  listTenants(): Promise<SuperAdminTenantItem[]> {
    return this.tenantsService.listAllTenants();
  }

  @Post()
  @SuperAdminOnly()
  createTenant(
    @Body() dto: CreateUniversityTenantDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<SuperAdminTenantItem> {
    return this.tenantsService.createTenant(
      dto,
      actor,
      extractRequestMeta(req),
    );
  }

  @Patch(':id')
  @SuperAdminOnly()
  updateTenant(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUniversityTenantDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<SuperAdminTenantItem> {
    return this.tenantsService.updateTenant(
      id,
      dto,
      actor,
      extractRequestMeta(req),
    );
  }

  @Post(':id/provision-domain')
  @SuperAdminOnly()
  retryDomainProvisioning(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<TenantDomainProvisioningResult> {
    return this.tenantsService.retryDomainProvisioning(
      id,
      actor,
      extractRequestMeta(req),
    );
  }
}

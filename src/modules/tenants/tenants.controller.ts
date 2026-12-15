import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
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
  BulkCreateTenantUsersDto,
  CreateTenantUserDto,
  CreateUniversityTenantDto,
  ListSecurityLogsQueryDto,
  ResetTenantUserPasswordDto,
  UpdateTenantPasswordPolicyDto,
  UpdateTenantStatusDto,
  UpdateUniversityTenantDto,
} from './dto/tenants.dto';
import type { TenantDomainProvisioningResult } from './tenant-domain-provisioning.service';
import {
  BulkCreateTenantUsersResponse,
  CreateTenantUserResponse,
  ImpersonateTenantAdminResponse,
  PublicTenantBranding,
  ResetTenantUserPasswordResponse,
  SuperAdminSecurityLogsResponse,
  SuperAdminTenantItem,
  SuperAdminTenantUsersResponse,
  TenantRolesAndUnitsResponse,
  TenantsService,
} from './tenants.service';

@Controller(['tenants', 'super-admin/tenants', 'api/super-admin/tenants'])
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

  @Get('security-logs')
  @SuperAdminOnly()
  listSecurityLogs(
    @Query() query: ListSecurityLogsQueryDto,
  ): Promise<SuperAdminSecurityLogsResponse> {
    return this.tenantsService.listSecurityLogs(query);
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

  @Patch(':id/password-policy')
  @SuperAdminOnly()
  updatePasswordPolicy(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTenantPasswordPolicyDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<SuperAdminTenantItem> {
    return this.tenantsService.updatePasswordPolicy(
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

  @Post(':id/impersonate')
  @SuperAdminOnly()
  impersonateTenantAdmin(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<ImpersonateTenantAdminResponse> {
    return this.tenantsService.impersonateTenantAdmin(
      id,
      actor,
      extractRequestMeta(req),
    );
  }

  @Get(':id/roles-and-units')
  @SuperAdminOnly()
  getTenantRolesAndUnits(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<TenantRolesAndUnitsResponse> {
    return this.tenantsService.getTenantRolesAndUnits(id);
  }

  @Get(':id/users')
  @SuperAdminOnly()
  listTenantUsers(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<SuperAdminTenantUsersResponse> {
    return this.tenantsService.listTenantUsers(id);
  }

  @Post(':id/users')
  @SuperAdminOnly()
  createTenantUser(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateTenantUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<CreateTenantUserResponse> {
    return this.tenantsService.createTenantUser(
      id,
      dto,
      actor,
      extractRequestMeta(req),
    );
  }

  @Post(':id/users/bulk')
  @SuperAdminOnly()
  bulkCreateTenantUsers(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: BulkCreateTenantUsersDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<BulkCreateTenantUsersResponse> {
    return this.tenantsService.bulkCreateTenantUsers(
      id,
      dto.users,
      actor,
      extractRequestMeta(req),
    );
  }

  @Post(':id/users/bulk-import')
  @SuperAdminOnly()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  bulkImportTenantUsersCsv(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<BulkCreateTenantUsersResponse> {
    if (!file || !file.buffer) {
      throw new BadRequestException('Please upload a valid CSV file');
    }
    return this.tenantsService.bulkImportTenantUsersCsv(
      id,
      file.buffer,
      actor,
      extractRequestMeta(req),
    );
  }

  @Patch(':id/users/:userId/password')
  @SuperAdminOnly()
  resetTenantUserPassword(
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: ResetTenantUserPasswordDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<ResetTenantUserPasswordResponse> {
    return this.tenantsService.resetTenantUserPassword(
      id,
      userId,
      dto,
      actor,
      extractRequestMeta(req),
    );
  }

  @Patch(':id/status')
  @SuperAdminOnly()
  updateTenantStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTenantStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<SuperAdminTenantItem> {
    return this.tenantsService.updateTenantStatus(
      id,
      dto,
      actor,
      extractRequestMeta(req),
    );
  }
}

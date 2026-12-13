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
import { CurrentTenantScope, CurrentUser, Roles } from '../../common/decorators';
import { RoleCode } from '../../common/enums';
import type { AuthenticatedUser, TenantScope } from '../../common/interfaces';
import { extractRequestMeta } from '../../common/utils';
import {
  Department,
  ProfileChangeRequest,
  Role,
  UserAssignmentHistory,
} from '../core/entities';
import {
  AdminActivityReportResult,
  AdminOverviewResult,
  AdminSafeUser,
  AdminService,
  AdminTicketsWorkReportResult,
  PaginatedAdminResult,
} from './admin.service';
import {
  CreateAdminDepartmentDto,
  CreateAdminUserDto,
  GetAdminActivityReportQueryDto,
  GetAdminTicketsWorkReportQueryDto,
  ListAdminAuditLogsQueryDto,
  ListAdminDepartmentsQueryDto,
  ListAdminNotesheetHistoryQueryDto,
  ListAdminProfileChangeRequestsQueryDto,
  ListAdminUsersQueryDto,
  UpdateAdminDepartmentDto,
  UpdateAdminProfileChangeRequestDto,
  UpdateAdminUserDto,
} from './dto/admin.dto';

@Controller('admin')
@Roles(RoleCode.ADMIN)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  getOverview(
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<AdminOverviewResult> {
    return this.adminService.getOverview(scope);
  }

  @Get('users')
  listUsers(
    @Query() query: ListAdminUsersQueryDto,
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<PaginatedAdminResult<AdminSafeUser>> {
    return this.adminService.listUsers(query, scope);
  }

  @Post('users')
  createUser(
    @Body() dto: CreateAdminUserDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<AdminSafeUser> {
    return this.adminService.createUser(
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Patch('users/:id')
  updateUser(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAdminUserDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<AdminSafeUser> {
    return this.adminService.updateUser(
      id,
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Get('users/:id/assignment-history')
  listUserAssignmentHistory(
    @Param('id', ParseIntPipe) id: number,
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<UserAssignmentHistory[]> {
    return this.adminService.listUserAssignmentHistory(id, scope);
  }

  @Get('roles')
  listRoles(@CurrentTenantScope() scope: TenantScope): Promise<Role[]> {
    return this.adminService.listRoles(scope);
  }

  @Get('departments')
  listDepartments(
    @Query() query: ListAdminDepartmentsQueryDto,
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<Department[]> {
    return this.adminService.listDepartments(scope, query);
  }

  @Post('departments')
  createDepartment(
    @Body() dto: CreateAdminDepartmentDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<Department> {
    return this.adminService.createDepartment(
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Patch('departments/:id')
  updateDepartment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAdminDepartmentDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<Department> {
    return this.adminService.updateDepartment(
      id,
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Get('org-units')
  listOrgUnits(
    @Query() query: ListAdminDepartmentsQueryDto,
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<Department[]> {
    return this.adminService.listDepartments(scope, query);
  }

  @Post('org-units')
  createOrgUnit(
    @Body() dto: CreateAdminDepartmentDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<Department> {
    return this.adminService.createDepartment(
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Patch('org-units/:id')
  updateOrgUnit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAdminDepartmentDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<Department> {
    return this.adminService.updateDepartment(
      id,
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Get('audit-logs')
  listAuditLogs(
    @Query() query: ListAdminAuditLogsQueryDto,
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<PaginatedAdminResult<Record<string, unknown>>> {
    return this.adminService.listAuditLogs(query, scope);
  }

  @Get('notesheet-history')
  listNotesheetHistory(
    @Query() query: ListAdminNotesheetHistoryQueryDto,
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<PaginatedAdminResult<Record<string, unknown>>> {
    return this.adminService.listNotesheetHistory(query, scope);
  }

  @Get('system-info')
  getSystemInfo(
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<Record<string, unknown>> {
    return this.adminService.getSystemInfo(scope);
  }

  @Get('reports/activity')
  getActivityReport(
    @Query() query: GetAdminActivityReportQueryDto,
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<AdminActivityReportResult> {
    return this.adminService.getActivityReport(query, scope);
  }

  @Get('profile-change-requests')
  listProfileChangeRequests(
    @Query() query: ListAdminProfileChangeRequestsQueryDto,
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<ProfileChangeRequest[]> {
    return this.adminService.listProfileChangeRequests(query, scope);
  }

  @Get(['tickets/work-report', 'profile-change-requests/work-report'])
  getTicketsWorkReport(
    @Query() query: GetAdminTicketsWorkReportQueryDto,
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<AdminTicketsWorkReportResult> {
    return this.adminService.getTicketsWorkReport(query, scope);
  }

  @Patch('profile-change-requests/:id')
  updateProfileChangeRequest(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAdminProfileChangeRequestDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<ProfileChangeRequest> {
    return this.adminService.updateProfileChangeRequest(
      id,
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }
}

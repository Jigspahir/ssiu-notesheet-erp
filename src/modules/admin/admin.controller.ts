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
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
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
  AdminSafeStudent,
  AdminSafeStudentMentor,
  AdminSafeUser,
  AdminService,
  AdminTicketsWorkReportResult,
  BulkStudentImportSummary,
  BulkUserImportSummary,
  PaginatedAdminResult,
} from './admin.service';
import {
  BulkImportStudentsDto,
  BulkImportUsersDto,
  CreateAdminDepartmentDto,
  CreateAdminStudentDto,
  CreateAdminUserDto,
  GetAdminActivityReportQueryDto,
  GetAdminTicketsWorkReportQueryDto,
  ListAdminAuditLogsQueryDto,
  ListAdminDepartmentsQueryDto,
  ListAdminNotesheetHistoryQueryDto,
  ListAdminProfileChangeRequestsQueryDto,
  ListAdminStudentsQueryDto,
  ListAdminUsersQueryDto,
  UpdateAdminDepartmentDto,
  UpdateAdminProfileChangeRequestDto,
  UpdateAdminStudentDto,
  UpdateAdminUserDto,
} from './dto/admin.dto';
import {
  parseStaffUserImportCsv,
  parseStudentImportCsv,
} from './helpers/csv-import.helper';

@Controller('admin')
@Roles(RoleCode.ADMIN)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  private sendCsvResponse(res: Response, filename: string, csv: string): void {
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    });
    res.send(csv);
  }

  @Get('overview')
  getOverview(
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<AdminOverviewResult> {
    return this.adminService.getOverview(scope);
  }

  @Get('users/template')
  downloadUsersTemplate(@Res() res: Response): void {
    const csv = [
      'full_name,email,role_code,employee_code,institute_code,department_code,office_code,designation,phone,password',
      'Dr. Priya Sharma,priya.sharma@swarrnim.edu.in,FACULTY,EMP-101,SSCIT,CSE,,Assistant Professor,9876543210,',
      'Prof. Rajesh Verma,rajesh.verma@swarrnim.edu.in,HOD,EMP-102,SSCIT,CSE,,Head of Department,9876543211,',
    ].join('\n');
    this.sendCsvResponse(res, 'staff-users-import-template.csv', csv);
  }

  @Post('users/bulk-import')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  bulkImportUsers(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: BulkImportUsersDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<BulkUserImportSummary> {
    if (file?.buffer) {
      const parsed = parseStaffUserImportCsv(file.buffer);
      return this.adminService.bulkImportUsers(
        parsed,
        user,
        scope,
        extractRequestMeta(req),
      );
    }
    if (Array.isArray(dto?.rows) && dto.rows.length > 0) {
      const parsed = dto.rows.map((r, index) => ({
        rowNumber: r.rowNumber ?? index + 1,
        fullName: r.fullName ?? '',
        email: r.email ?? '',
        roleCode: r.roleCode ?? 'FACULTY',
        employeeCode: r.employeeCode,
        instituteCode: r.instituteCode,
        departmentCode: r.departmentCode,
        officeCode: r.officeCode,
        designation: r.designation,
        phone: r.phone,
        password: r.password,
      }));
      return this.adminService.bulkImportUsers(
        parsed,
        user,
        scope,
        extractRequestMeta(req),
      );
    }
    throw new BadRequestException(
      'Please upload a CSV file or provide a non-empty rows array',
    );
  }

  @Get('users/export')
  async exportUsers(
    @Query() query: ListAdminUsersQueryDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const result = await this.adminService.exportUsersCsv(
      query,
      user,
      scope,
      extractRequestMeta(req),
    );
    this.sendCsvResponse(res, result.filename, result.csv);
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

  @Get('students/template')
  downloadStudentTemplate(@Res() res: Response): void {
    const csv = [
      'enrollment_no,full_name,email,phone,institute_code,department_code,semester,batch_year,mentor_email,password',
      '24SSIU001,Aarav Patel,aarav.patel@swarrnim.edu.in,9876543210,SSCIT,CSE,3,2024-28,ananya.mehta@swarrnim.edu.in,Student@123',
      '24SSIU002,Diya Shah,diya.shah@swarrnim.edu.in,9876543211,SSCIT,CSE,3,2024-28,ananya.mehta@swarrnim.edu.in,Student@123',
    ].join('\n');
    this.sendCsvResponse(res, 'student-import-template.csv', csv);
  }

  @Get('students/export')
  async exportStudents(
    @Query() query: ListAdminStudentsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const result = await this.adminService.exportStudentsCsv(
      query,
      user,
      scope,
      extractRequestMeta(req),
    );
    this.sendCsvResponse(res, result.filename, result.csv);
  }

  @Get('students/mentors')
  listStudentMentors(
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<AdminSafeStudentMentor[]> {
    return this.adminService.listStudentMentors(scope);
  }

  @Get('students')
  listStudents(
    @Query() query: ListAdminStudentsQueryDto,
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<PaginatedAdminResult<AdminSafeStudent>> {
    return this.adminService.listStudents(query, scope);
  }

  @Post('students')
  createStudent(
    @Body() dto: CreateAdminStudentDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<AdminSafeStudent> {
    return this.adminService.createStudent(
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Post('students/bulk-import')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  bulkImportStudents(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: BulkImportStudentsDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<BulkStudentImportSummary> {
    if (file?.buffer) {
      const parsed = parseStudentImportCsv(file.buffer);
      return this.adminService.bulkImportStudents(
        parsed,
        user,
        scope,
        extractRequestMeta(req),
      );
    }
    if (Array.isArray(dto?.rows) && dto.rows.length > 0) {
      const normalized = dto.rows.map((r, i) => ({
        rowNumber: r.rowNumber ?? i + 2,
        enrollmentNo: r.enrollmentNo ?? '',
        fullName: r.fullName ?? '',
        email: r.email ?? '',
        phone: r.phone,
        instituteCode: r.instituteCode,
        departmentCode: r.departmentCode,
        semester: r.semester,
        batchYear: r.batchYear,
        mentorEmail: r.mentorEmail,
        password: r.password ?? '',
      }));
      return this.adminService.bulkImportStudents(
        normalized,
        user,
        scope,
        extractRequestMeta(req),
      );
    }
    throw new BadRequestException(
      'Upload a CSV file (field "file") or provide non-empty rows',
    );
  }

  @Patch('students/:id')
  updateStudent(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAdminStudentDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<AdminSafeStudent> {
    return this.adminService.updateStudent(
      id,
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }
}

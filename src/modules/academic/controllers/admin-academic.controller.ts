import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentTenantScope, CurrentUser, Roles } from '../../../common/decorators';
import { AcademicDayOfWeek, RoleCode } from '../../../common/enums';
import type { AuthenticatedUser, TenantScope } from '../../../common/interfaces';
import { AcademicService } from '../academic.service';
import {
  CreateAcademicBatchDto,
  CreateAcademicSubjectDto,
  CreateBosSyllabusDto,
  CreateCalendarEventDto,
  CreateTimetableSlotDto,
  EnrollStudentsDto,
  PublishTimetableDto,
  UpdateAcademicBatchDto,
  UpdateAcademicSubjectDto,
  UpdateBosSyllabusDto,
  UpdateEnrollmentDto,
  UpdateTimetableSlotDto,
  UpsertWorkloadRuleDto,
} from '../dto/academic.dto';

function parseOptionalInt(value?: string): number | undefined {
  if (value === undefined || value === null || value.trim() === '') {
    return undefined;
  }
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : undefined;
}

@Controller(['admin/academic', 'api/admin/academic'])
@Roles(RoleCode.ADMIN, RoleCode.SUPER_ADMIN)
export class AdminAcademicController {
  constructor(private readonly academicService: AcademicService) {}

  private resolveUniversityId(
    scope: TenantScope,
    user: AuthenticatedUser,
  ): number {
    const universityId = scope.universityId ?? user.universityId;
    if (!universityId) {
      throw new ForbiddenException('University tenant scope is required');
    }
    return universityId;
  }

  @Get('lookups')
  getLookups(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.academicService.getAdminLookups(
      this.resolveUniversityId(scope, user),
    );
  }

  @Get('batches')
  listBatches(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Query('departmentId') departmentId?: string,
    @Query('search') search?: string,
  ) {
    return this.academicService.listBatches(
      this.resolveUniversityId(scope, user),
      {
        departmentId: parseOptionalInt(departmentId),
        search,
      },
    );
  }

  @Post('batches')
  createBatch(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAcademicBatchDto,
  ) {
    return this.academicService.createBatch(
      this.resolveUniversityId(scope, user),
      dto,
    );
  }

  @Patch('batches/:id')
  updateBatch(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAcademicBatchDto,
  ) {
    return this.academicService.updateBatch(
      this.resolveUniversityId(scope, user),
      id,
      dto,
    );
  }

  @Delete('batches/:id')
  deleteBatch(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.academicService.deleteBatch(
      this.resolveUniversityId(scope, user),
      id,
    );
  }

  @Get('enrollments')
  listEnrollments(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Query('batchId') batchId?: string,
  ) {
    return this.academicService.listEnrollments(
      this.resolveUniversityId(scope, user),
      parseOptionalInt(batchId),
    );
  }

  @Post('enrollments')
  enrollStudents(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: EnrollStudentsDto,
  ) {
    return this.academicService.enrollStudents(
      this.resolveUniversityId(scope, user),
      dto,
    );
  }

  @Patch('enrollments/:id')
  updateEnrollment(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateEnrollmentDto,
  ) {
    return this.academicService.updateEnrollment(
      this.resolveUniversityId(scope, user),
      id,
      dto,
    );
  }

  @Delete('enrollments/:id')
  deleteEnrollment(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.academicService.deleteEnrollment(
      this.resolveUniversityId(scope, user),
      id,
    );
  }

  @Get('subjects')
  listSubjects(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Query('batchId') batchId?: string,
    @Query('facultyUserId') facultyUserId?: string,
    @Query('search') search?: string,
  ) {
    return this.academicService.listSubjects(
      this.resolveUniversityId(scope, user),
      {
        batchId: parseOptionalInt(batchId),
        facultyUserId: parseOptionalInt(facultyUserId),
        search,
      },
    );
  }

  @Post('subjects')
  createSubject(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAcademicSubjectDto,
  ) {
    return this.academicService.createSubject(
      this.resolveUniversityId(scope, user),
      dto,
    );
  }

  @Patch('subjects/:id')
  updateSubject(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAcademicSubjectDto,
  ) {
    return this.academicService.updateSubject(
      this.resolveUniversityId(scope, user),
      id,
      dto,
    );
  }

  @Delete('subjects/:id')
  deleteSubject(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.academicService.deleteSubject(
      this.resolveUniversityId(scope, user),
      id,
    );
  }

  @Get('timetable')
  listTimetable(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Query('batchId') batchId?: string,
    @Query('dayOfWeek') dayOfWeek?: AcademicDayOfWeek,
  ) {
    return this.academicService.listTimetable(
      this.resolveUniversityId(scope, user),
      {
        batchId: parseOptionalInt(batchId),
        dayOfWeek:
          dayOfWeek &&
          Object.values(AcademicDayOfWeek).includes(dayOfWeek)
            ? dayOfWeek
            : undefined,
      },
    );
  }

  @Post('timetable')
  createTimetableSlot(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTimetableSlotDto,
  ) {
    return this.academicService.createTimetableSlot(
      this.resolveUniversityId(scope, user),
      dto,
    );
  }

  @Patch('timetable/:id')
  updateTimetableSlot(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTimetableSlotDto,
  ) {
    return this.academicService.updateTimetableSlot(
      this.resolveUniversityId(scope, user),
      id,
      dto,
    );
  }

  @Delete('timetable/:id')
  deleteTimetableSlot(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.academicService.deleteTimetableSlot(
      this.resolveUniversityId(scope, user),
      id,
    );
  }

  @Post('timetable/publish')
  publishTimetable(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PublishTimetableDto,
  ) {
    return this.academicService.publishBatchTimetable(
      this.resolveUniversityId(scope, user),
      dto,
    );
  }

  @Get('calendar')
  listCalendarEvents(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.academicService.listCalendarEvents(
      this.resolveUniversityId(scope, user),
    );
  }

  @Post('calendar')
  createCalendarEvent(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCalendarEventDto,
  ) {
    return this.academicService.createCalendarEvent(
      this.resolveUniversityId(scope, user),
      dto,
    );
  }

  @Delete('calendar/:id')
  deleteCalendarEvent(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.academicService.deleteCalendarEvent(
      this.resolveUniversityId(scope, user),
      id,
    );
  }

  @Get('bos-syllabus')
  listBosSyllabi(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Query('subjectId') subjectId?: string,
  ) {
    return this.academicService.listBosSyllabi(
      this.resolveUniversityId(scope, user),
      parseOptionalInt(subjectId),
    );
  }

  @Post('bos-syllabus')
  createBosSyllabus(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateBosSyllabusDto,
  ) {
    return this.academicService.createBosSyllabus(
      this.resolveUniversityId(scope, user),
      dto,
    );
  }

  @Patch('bos-syllabus/:id')
  updateBosSyllabus(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateBosSyllabusDto,
  ) {
    return this.academicService.updateBosSyllabus(
      this.resolveUniversityId(scope, user),
      id,
      dto,
    );
  }

  @Delete('bos-syllabus/:id')
  deleteBosSyllabus(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.academicService.deleteBosSyllabus(
      this.resolveUniversityId(scope, user),
      id,
    );
  }

  @Get('workload')
  getWorkloadSummary(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.academicService.getFacultyWorkloadSummary(
      this.resolveUniversityId(scope, user),
    );
  }

  @Post('workload-rules')
  upsertWorkloadRule(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpsertWorkloadRuleDto,
  ) {
    return this.academicService.upsertWorkloadRule(
      this.resolveUniversityId(scope, user),
      dto,
    );
  }

  @Delete('workload-rules/:id')
  deleteWorkloadRule(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.academicService.deleteWorkloadRule(
      this.resolveUniversityId(scope, user),
      id,
    );
  }

  @Get('attendance/audit-logs')
  listAttendanceAuditLogs(
    @CurrentTenantScope() scope: TenantScope,
    @CurrentUser() user: AuthenticatedUser,
    @Query('subjectId') subjectId?: string,
  ) {
    return this.academicService.listAttendanceAuditLogs(
      { ...user, universityId: this.resolveUniversityId(scope, user) },
      { subjectId: parseOptionalInt(subjectId) },
    );
  }
}

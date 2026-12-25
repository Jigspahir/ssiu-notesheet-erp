import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { CurrentUser, Roles } from '../../../common/decorators';
import { AcademicMaterialType, ExtraLectureApprovalStatus, RoleCode } from '../../../common/enums';
import type { AuthenticatedUser } from '../../../common/interfaces';
import { AcademicService } from '../academic.service';
import {
  CreateAcademicMaterialDto,
  CreateExtraLectureRequestDto,
  MarkAttendanceDto,
  ReviewExtraLectureRequestDto,
} from '../dto/academic.dto';

function parseOptionalInt(value?: string): number | undefined {
  if (value === undefined || value === null || value.trim() === '') {
    return undefined;
  }
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : undefined;
}

@Controller(['faculty/academic', 'api/faculty/academic'])
@Roles(RoleCode.FACULTY, RoleCode.HOD, RoleCode.HOI)
export class FacultyAcademicController {
  constructor(private readonly academicService: AcademicService) {}

  @Get('subjects')
  @Roles(RoleCode.FACULTY, RoleCode.HOD)
  listSubjects(@CurrentUser() user: AuthenticatedUser) {
    return this.academicService.listFacultySubjects(user);
  }

  @Get('attendance/sheet')
  @Roles(RoleCode.FACULTY, RoleCode.HOD)
  getAttendanceSheet(
    @CurrentUser() user: AuthenticatedUser,
    @Query('subjectId', ParseIntPipe) subjectId: number,
    @Query('attendanceDate') attendanceDate?: string,
    @Query('sessionSlot') sessionSlot?: string,
  ) {
    const dateValue =
      attendanceDate?.trim() ||
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
      throw new BadRequestException('attendanceDate must be YYYY-MM-DD');
    }
    return this.academicService.getFacultyAttendanceSheet(user, {
      subjectId,
      attendanceDate: dateValue,
      sessionSlot,
    });
  }

  @Post('attendance')
  @Roles(RoleCode.FACULTY, RoleCode.HOD)
  markAttendance(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: MarkAttendanceDto,
  ) {
    return this.academicService.markAttendance(user, dto);
  }

  @Get('extra-lecture-requests')
  @Roles(RoleCode.FACULTY, RoleCode.HOD, RoleCode.HOI)
  listExtraLectureRequests(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: ExtraLectureApprovalStatus,
  ) {
    return this.academicService.listExtraLectureRequests(
      user,
      status && Object.values(ExtraLectureApprovalStatus).includes(status)
        ? status
        : undefined,
    );
  }

  @Get('override-requests')
  @Roles(RoleCode.FACULTY, RoleCode.HOD, RoleCode.HOI)
  listOverrideRequests(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: ExtraLectureApprovalStatus,
  ) {
    return this.academicService.listExtraLectureRequests(
      user,
      status && Object.values(ExtraLectureApprovalStatus).includes(status)
        ? status
        : undefined,
    );
  }

  @Post('attendance/override-request')
  @Roles(RoleCode.FACULTY, RoleCode.HOD)
  submitAttendanceOverrideRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateExtraLectureRequestDto,
  ) {
    return this.academicService.submitExtraLectureRequest(user, dto);
  }

  @Post('extra-lecture-requests')
  @Roles(RoleCode.FACULTY, RoleCode.HOD)
  submitExtraLectureRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateExtraLectureRequestDto,
  ) {
    return this.academicService.submitExtraLectureRequest(user, dto);
  }

  @Post('override-requests')
  @Roles(RoleCode.FACULTY, RoleCode.HOD)
  submitOverrideRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateExtraLectureRequestDto,
  ) {
    return this.academicService.submitExtraLectureRequest(user, dto);
  }

  @Patch('extra-lecture-requests/:id/review')
  @Roles(RoleCode.HOD, RoleCode.HOI)
  reviewExtraLectureRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewExtraLectureRequestDto,
  ) {
    return this.academicService.reviewExtraLectureRequest(user, id, dto);
  }

  @Patch('override-requests/:id/review')
  @Roles(RoleCode.HOD, RoleCode.HOI)
  reviewOverrideRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewExtraLectureRequestDto,
  ) {
    return this.academicService.reviewExtraLectureRequest(user, id, dto);
  }

  @Get('attendance/report')
  @Roles(RoleCode.FACULTY, RoleCode.HOD)
  getAttendanceReport(
    @CurrentUser() user: AuthenticatedUser,
    @Query('subjectId') subjectId?: string,
    @Query('batchId') batchId?: string,
    @Query('threshold') threshold?: string,
    @Query('onlyLow') onlyLow?: string,
  ) {
    return this.academicService.getLowAttendanceReport(user, {
      subjectId: parseOptionalInt(subjectId),
      batchId: parseOptionalInt(batchId),
      threshold: parseOptionalInt(threshold),
      onlyLow: onlyLow === 'true' || onlyLow === '1',
    });
  }

  @Get('attendance/audit-logs')
  getAttendanceAuditLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Query('subjectId') subjectId?: string,
  ) {
    return this.academicService.listAttendanceAuditLogs(user, {
      subjectId: parseOptionalInt(subjectId),
    });
  }

  @Get('materials')
  @Roles(RoleCode.FACULTY, RoleCode.HOD)
  listMaterials(
    @CurrentUser() user: AuthenticatedUser,
    @Query('subjectId') subjectId?: string,
    @Query('materialType') materialType?: AcademicMaterialType,
  ) {
    return this.academicService.listMaterialsForFaculty(user, {
      subjectId: parseOptionalInt(subjectId),
      materialType:
        materialType &&
        Object.values(AcademicMaterialType).includes(materialType)
          ? materialType
          : undefined,
    });
  }

  @Post('materials')
  @Roles(RoleCode.FACULTY, RoleCode.HOD)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
  createMaterial(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAcademicMaterialDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.academicService.createMaterialForFaculty(user, dto, file);
  }

  @Delete('materials/:id')
  @Roles(RoleCode.FACULTY, RoleCode.HOD)
  deleteMaterial(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.academicService.deleteMaterialForFaculty(user, id);
  }

  @Get('materials/:id/download')
  async downloadMaterial(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
  ): Promise<void> {
    const fileInfo = await this.academicService.downloadMaterialForUser(user, id);
    res.setHeader('Content-Type', fileInfo.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(fileInfo.fileName)}"`,
    );
    res.sendFile(fileInfo.absPath);
  }
}
